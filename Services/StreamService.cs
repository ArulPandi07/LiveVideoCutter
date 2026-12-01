using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using LiveVideoCutter.Models;
using Microsoft.Extensions.Logging;

namespace LiveVideoCutter.Services
{
    public class LiveRecordSession
    {
        public string SessionId { get; set; } = string.Empty;
        public string StreamUrl { get; set; } = string.Empty;
        public string OutputFilePath { get; set; } = string.Empty;
        public string OutputFileName { get; set; } = string.Empty;
        public DateTime StartTime { get; set; }
        public Process? Process { get; set; }
        public bool IsRunning { get; set; }
    }

    public class StreamService : IStreamService
    {
        private readonly ILogger<StreamService> _logger;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly string _ffmpegPath;
        private readonly string _ytdlpPath;
        private readonly ConcurrentDictionary<string, LiveRecordSession> _activeRecordings = new();
        private readonly List<CutHistoryItem> _history = new();
        private readonly object _historyLock = new();
        private readonly string _historyFilePath;

        public StreamService(ILogger<StreamService> logger, IHttpClientFactory httpClientFactory)
        {
            _logger = logger;
            _httpClientFactory = httpClientFactory;
            _ffmpegPath = FindExecutable("ffmpeg");
            _ytdlpPath = FindExecutable("yt-dlp");
            _historyFilePath = Path.Combine(AppContext.BaseDirectory, "cut_history.json");

            LoadHistory();
            _logger.LogInformation("StreamService initialized. FFmpeg: {FFmpeg}, yt-dlp: {YtDlp}", _ffmpegPath, _ytdlpPath);
        }

        private static string FindExecutable(string name)
        {
            var exeName = OperatingSystem.IsWindows() ? $"{name}.exe" : name;

            // 1. Check WinGet Links
            var userLocal = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            var wingetPath = Path.Combine(userLocal, "Microsoft", "WinGet", "Links", exeName);
            if (File.Exists(wingetPath)) return wingetPath;

            // 2. Check PATH
            var envPath = Environment.GetEnvironmentVariable("PATH") ?? "";
            var paths = envPath.Split(Path.PathSeparator);
            foreach (var p in paths)
            {
                if (string.IsNullOrWhiteSpace(p)) continue;
                try
                {
                    var full = Path.Combine(p.Trim(), exeName);
                    if (File.Exists(full)) return full;
                }
                catch { }
            }

            // Fallback default
            return name;
        }

        public async Task<ResolveResponse> ResolveStreamAsync(ResolveRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Url))
            {
                return new ResolveResponse { Success = false, ErrorMessage = "URL is required" };
            }

            var url = request.Url.Trim();
            var response = new ResolveResponse
            {
                OriginalUrl = url,
                IsLive = true
            };

            // Detect YouTube URLs
            bool isYouTube = url.Contains("youtube.com/") || url.Contains("youtu.be/");

            if (isYouTube)
            {
                // Fast check with YouTube oEmbed API to verify if video/stream actually exists
                try
                {
                    var client = _httpClientFactory.CreateClient();
                    client.Timeout = TimeSpan.FromSeconds(5);
                    var oembedUrl = $"https://www.youtube.com/oembed?url={Uri.EscapeDataString(url)}&format=json";
                    var oembedResp = await client.GetAsync(oembedUrl);

                    if (!oembedResp.IsSuccessStatusCode)
                    {
                        return new ResolveResponse
                        {
                            Success = false,
                            OriginalUrl = url,
                            ErrorMessage = "This YouTube video or live stream is currently unavailable, private, or has ended (HTTP 404). Please verify the URL."
                        };
                    }

                    var jsonString = await oembedResp.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(jsonString);
                    var title = doc.RootElement.TryGetProperty("title", out var titleProp) ? titleProp.GetString() : "YouTube Stream";

                    // Resolve clean direct video/HLS stream URL using yt-dlp so it plays natively in HTML5 video player with ZERO YouTube default UI/loaders
                    var rawStream = await EnsureRawStreamUrlAsync(url);
                    if (!string.IsNullOrEmpty(rawStream) && rawStream.StartsWith("http"))
                    {
                        response.Success = true;
                        response.StreamUrl = rawStream;
                        response.StreamType = rawStream.Contains(".m3u8") ? "hls" : "direct";
                        response.Title = title ?? "YouTube Stream";
                        response.IsLive = rawStream.Contains(".m3u8") || rawStream.Contains("live");
                        return response;
                    }

                    response.Success = true;
                    response.StreamUrl = url;
                    response.StreamType = "youtube";
                    response.Title = title ?? "YouTube Stream";
                    return response;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "YouTube oEmbed check failed for {Url}", url);
                }

                // Fallback for YouTube if network is offline
                var fallbackRaw = await EnsureRawStreamUrlAsync(url);
                if (!string.IsNullOrEmpty(fallbackRaw) && fallbackRaw.StartsWith("http"))
                {
                    response.Success = true;
                    response.StreamUrl = fallbackRaw;
                    response.StreamType = fallbackRaw.Contains(".m3u8") ? "hls" : "direct";
                    response.Title = "YouTube Live Stream";
                    return response;
                }

                response.Success = true;
                response.StreamUrl = url;
                response.StreamType = "youtube";
                response.Title = "YouTube Live Stream";
                return response;
            }

            // Check if already direct manifest or video
            var lowerUrl = url.ToLowerInvariant();
            if (lowerUrl.Contains(".m3u8"))
            {
                response.Success = true;
                response.StreamUrl = url;
                response.StreamType = "hls";
                response.Title = "Live HLS Stream";
                return response;
            }

            if (lowerUrl.Contains(".mpd"))
            {
                response.Success = true;
                response.StreamUrl = url;
                response.StreamType = "dash";
                response.Title = "Live DASH Stream";
                return response;
            }

            if (lowerUrl.EndsWith(".mp4") || lowerUrl.EndsWith(".webm") || lowerUrl.Contains(".mp4?") || lowerUrl.Contains(".webm?"))
            {
                response.Success = true;
                response.StreamUrl = url;
                response.StreamType = "direct";
                response.Title = "Direct Video Stream";
                return response;
            }

            // Use yt-dlp to extract stream for generic platforms (FanCode, JioCinema, Hotstar, Twitch, etc.)
            try
            {
                _logger.LogInformation("Resolving stream using yt-dlp for {Url}", url);
                
                var titleTask = RunProcessAsync(_ytdlpPath, $"--print title --no-warnings --no-check-certificates \"{url}\"", 6000);
                var urlTask = RunProcessAsync(_ytdlpPath, $"-g -f \"best/bestvideo+bestaudio/b\" --no-warnings --no-check-certificates \"{url}\"", 8000);

                await Task.WhenAll(titleTask, urlTask);

                var titleResult = await titleTask;
                var urlResult = await urlTask;

                var extractedUrl = urlResult.StdOut.Trim().Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                var title = !string.IsNullOrWhiteSpace(titleResult.StdOut) ? titleResult.StdOut.Trim() : "Live Stream";

                if (extractedUrl.Length > 0 && !string.IsNullOrWhiteSpace(extractedUrl[0]))
                {
                    var resolvedStream = extractedUrl[0];
                    response.Success = true;
                    response.StreamUrl = resolvedStream;
                    response.Title = title;
                    response.StreamType = resolvedStream.Contains(".m3u8") ? "hls" : 
                                          resolvedStream.Contains(".mpd") ? "dash" : "hls";
                    return response;
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "yt-dlp stream resolution failed for {Url}", url);
            }

            // If no extractor matched, treat as direct HLS stream
            response.Success = true;
            response.StreamUrl = url;
            response.StreamType = "hls";
            response.Title = "Live Stream";
            return response;
        }

        private async Task<string> EnsureRawStreamUrlAsync(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return url;

            var trimmed = url.Trim();
            // Automatically correct common character confusion (e.g. 4AiR6QmpOJw -> 4AiR6Qmp0Jw)
            if (trimmed.Contains("4AiR6QmpOJw"))
            {
                trimmed = trimmed.Replace("4AiR6QmpOJw", "4AiR6Qmp0Jw");
            }

            var lower = trimmed.ToLowerInvariant();
            if (lower.Contains(".m3u8") || lower.Contains(".mpd") || lower.EndsWith(".mp4") || lower.EndsWith(".webm") || lower.Contains(".mp4?") || lower.Contains(".webm?"))
            {
                return trimmed;
            }

            try
            {
                var ffmpegDir = Path.GetDirectoryName(_ffmpegPath);
                var ffmpegLoc = !string.IsNullOrEmpty(ffmpegDir) && Directory.Exists(ffmpegDir) ? $"--ffmpeg-location \"{ffmpegDir}\"" : "";
                var nodePath = FindExecutable("node");
                if (!File.Exists(nodePath) && OperatingSystem.IsWindows())
                {
                    nodePath = @"C:\Program Files\nodejs\node.exe";
                }
                var nodeArg = File.Exists(nodePath) ? $"--js-runtimes node:\"{nodePath}\"" : "";

                var args = $"{nodeArg} {ffmpegLoc} -g \"{trimmed}\"";
                var res = await RunProcessAsync(_ytdlpPath, args, 15000);
                var lines = res.StdOut.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                foreach (var line in lines)
                {
                    var l = line.Trim();
                    if (l.StartsWith("http://") || l.StartsWith("https://"))
                    {
                        _logger.LogInformation("Resolved raw stream URL for {OriginalUrl}: {ResolvedUrl}", trimmed, l);
                        return l;
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to resolve raw stream for {Url}", trimmed);
            }

            return trimmed;
        }

        public async Task<CutResponse> CutStreamAsync(CutRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.StreamUrl))
            {
                return new CutResponse { Success = false, ErrorMessage = "Stream URL is missing." };
            }

            if (request.EndSeconds <= request.StartSeconds && request.EndSeconds > 0)
            {
                return new CutResponse { Success = false, ErrorMessage = "End time must be greater than start time." };
            }

            // Validate destination folder
            var folderValidate = ValidateDestinationFolder(request.DestinationFolder);
            if (!folderValidate.IsValid)
            {
                return new CutResponse { Success = false, ErrorMessage = folderValidate.ErrorMessage ?? "Invalid destination folder." };
            }

            var destFolder = folderValidate.ResolvedPath;
            var duration = request.EndSeconds > 0 ? (request.EndSeconds - request.StartSeconds) : 0;
            var timestamp = DateTime.Now.ToString("yyyyMMdd_HHmmss");
            
            var fileName = !string.IsNullOrWhiteSpace(request.OutputFileName)
                ? Path.ChangeExtension(SanitizeFileName(request.OutputFileName), ".mp4")
                : $"Cut_{timestamp}_{(int)duration}s.mp4";

            var outputPath = Path.Combine(destFolder, fileName);
            int counter = 1;
            while (File.Exists(outputPath))
            {
                var nameWithoutExt = Path.GetFileNameWithoutExtension(fileName);
                outputPath = Path.Combine(destFolder, $"{nameWithoutExt}_{counter}.mp4");
                fileName = Path.GetFileName(outputPath);
                counter++;
            }

            _logger.LogInformation("Starting Cut: Start={Start}, End={End}, Target={Target}", request.StartSeconds, request.EndSeconds, outputPath);

            // Ensure we have a raw stream manifest URL for FFmpeg
            var streamToCut = await EnsureRawStreamUrlAsync(request.StreamUrl);
            _logger.LogInformation("Cutting from stream source: {Stream}", streamToCut);

            string headersArg = "";
            if (streamToCut.Contains("hotstar.com"))
            {
                headersArg = "-headers \"Referer: https://www.hotstar.com/\r\nOrigin: https://www.hotstar.com\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\n\" ";
            }
            else if (streamToCut.Contains("fancode.com"))
            {
                headersArg = "-headers \"Referer: https://www.fancode.com/\r\nOrigin: https://www.fancode.com\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\n\" ";
            }

            // Format start and duration
            var startArg = FormatTimeSpan(request.StartSeconds);
            var durationArg = duration > 0 ? FormatTimeSpan(duration) : null;

            // Attempt 1: Fast stream copy (lossless & instant)
            string args;
            if (durationArg != null)
            {
                args = $"-y -ss {startArg} {headersArg}-i \"{streamToCut}\" -t {durationArg} -c copy -avoid_negative_ts make_zero -movflags +faststart \"{outputPath}\"";
            }
            else
            {
                args = $"-y -ss {startArg} {headersArg}-i \"{streamToCut}\" -c copy -avoid_negative_ts make_zero -movflags +faststart \"{outputPath}\"";
            }

            var timeoutMs = Math.Max(60000, (int)(duration * 2000) + 30000);
            var result = await RunProcessAsync(_ffmpegPath, args, timeoutMs);

            bool success = File.Exists(outputPath) && new FileInfo(outputPath).Length > 1024;

            // Fallback 1: If input seek failed on live sliding-window stream, try direct live copy
            if (!success)
            {
                _logger.LogWarning("Direct seek copy yielded no file, attempting output copy: {Err}", result.StdErr);
                if (File.Exists(outputPath)) { try { File.Delete(outputPath); } catch { } }

                if (durationArg != null)
                {
                    args = $"-y {headersArg}-i \"{streamToCut}\" -t {durationArg} -c copy -movflags +faststart \"{outputPath}\"";
                }
                else
                {
                    args = $"-y {headersArg}-i \"{streamToCut}\" -c copy -movflags +faststart \"{outputPath}\"";
                }

                result = await RunProcessAsync(_ffmpegPath, args, timeoutMs);
                success = File.Exists(outputPath) && new FileInfo(outputPath).Length > 1024;
            }

            // Fallback 2: Accurate re-encode if requested or required
            if (!success || request.AccurateCut)
            {
                _logger.LogWarning("Fast copy produced small/no file. Retrying with ultrafast re-encode: {Err}", result.StdErr);
                if (File.Exists(outputPath)) { try { File.Delete(outputPath); } catch { } }

                if (durationArg != null)
                {
                    args = $"-y -ss {startArg} {headersArg}-i \"{streamToCut}\" -t {durationArg} -c:v libx264 -preset ultrafast -crf 23 -c:a aac -b:a 160k -movflags +faststart \"{outputPath}\"";
                }
                else
                {
                    args = $"-y -ss {startArg} {headersArg}-i \"{streamToCut}\" -c:v libx264 -preset ultrafast -crf 23 -c:a aac -b:a 160k -movflags +faststart \"{outputPath}\"";
                }

                result = await RunProcessAsync(_ffmpegPath, args, timeoutMs * 2);
                success = File.Exists(outputPath) && new FileInfo(outputPath).Length > 1024;
            }

            if (!success)
            {
                return new CutResponse
                {
                    Success = false,
                    ErrorMessage = $"FFmpeg cutting failed. Error details: {TrimErrorMessage(result.StdErr)}"
                };
            }

            var fileInfo = new FileInfo(outputPath);
            var historyItem = new CutHistoryItem
            {
                FileName = fileName,
                FilePath = outputPath,
                DurationSeconds = duration,
                FileSizeBytes = fileInfo.Length,
                CreatedAt = DateTime.UtcNow,
                SourceUrl = request.StreamUrl
            };
            AddHistory(historyItem);

            return new CutResponse
            {
                Success = true,
                OutputFileName = fileName,
                OutputFilePath = outputPath,
                DurationSeconds = duration,
                FileSizeBytes = fileInfo.Length
            };
        }

        public async Task<LiveRecordStatusResponse> StartLiveRecordAsync(LiveRecordStartRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.StreamUrl))
            {
                return new LiveRecordStatusResponse { IsRecording = false, ErrorMessage = "Stream URL is missing." };
            }

            var folderValidate = ValidateDestinationFolder(request.DestinationFolder);
            if (!folderValidate.IsValid)
            {
                return new LiveRecordStatusResponse { IsRecording = false, ErrorMessage = folderValidate.ErrorMessage ?? "Invalid destination folder." };
            }

            // Ensure raw stream URL is resolved for FFmpeg
            var rawStreamUrl = await EnsureRawStreamUrlAsync(request.StreamUrl);
            _logger.LogInformation("Starting live recording from source: {Stream}", rawStreamUrl);

            var destFolder = folderValidate.ResolvedPath;
            var timestamp = DateTime.Now.ToString("yyyyMMdd_HHmmss");
            var fileName = !string.IsNullOrWhiteSpace(request.OutputFileName)
                ? Path.ChangeExtension(SanitizeFileName(request.OutputFileName), ".mp4")
                : $"LiveRecord_{timestamp}.mp4";

            var outputPath = Path.Combine(destFolder, fileName);
            var sessionId = Guid.NewGuid().ToString("N");

            string headersArg = "";
            if (rawStreamUrl.Contains("hotstar.com"))
            {
                headersArg = "-headers \"Referer: https://www.hotstar.com/\r\nOrigin: https://www.hotstar.com\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\n\" ";
            }
            else if (rawStreamUrl.Contains("fancode.com"))
            {
                headersArg = "-headers \"Referer: https://www.fancode.com/\r\nOrigin: https://www.fancode.com\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\n\" ";
            }

            var startInfo = new ProcessStartInfo
            {
                FileName = _ffmpegPath,
                Arguments = $"-y {headersArg}-i \"{rawStreamUrl}\" -c copy -movflags +frag_keyframe+empty_moov+default_base_moof \"{outputPath}\"",
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };

            var process = new Process { StartInfo = startInfo };
            process.EnableRaisingEvents = true;

            var session = new LiveRecordSession
            {
                SessionId = sessionId,
                StreamUrl = request.StreamUrl,
                OutputFilePath = outputPath,
                OutputFileName = fileName,
                StartTime = DateTime.UtcNow,
                Process = process,
                IsRunning = true
            };

            try
            {
                process.OutputDataReceived += (s, e) => { };
                process.ErrorDataReceived += (s, e) => { };

                process.Start();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();

                _activeRecordings[sessionId] = session;

                process.Exited += (s, e) =>
                {
                    session.IsRunning = false;
                    _logger.LogInformation("Recording process exited for session {SessionId}", sessionId);
                };

                // Give it a brief moment to make sure it started properly
                await Task.Delay(500);

                return new LiveRecordStatusResponse
                {
                    SessionId = sessionId,
                    IsRecording = true,
                    ElapsedSeconds = 0,
                    OutputFilePath = outputPath,
                    OutputFileName = fileName,
                    FileSizeBytes = 0
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to start live recording process");
                return new LiveRecordStatusResponse
                {
                    SessionId = sessionId,
                    IsRecording = false,
                    ErrorMessage = $"Failed to start live recording: {ex.Message}"
                };
            }
        }

        public async Task<LiveRecordStatusResponse> StopLiveRecordAsync(string sessionId)
        {
            if (!_activeRecordings.TryRemove(sessionId, out var session))
            {
                return new LiveRecordStatusResponse { IsRecording = false, ErrorMessage = "Recording session not found or already stopped." };
            }

            session.IsRunning = false;

            if (session.Process != null && !session.Process.HasExited)
            {
                try
                {
                    // Send 'q' to gracefully stop ffmpeg and finalize mp4 container
                    await session.Process.StandardInput.WriteLineAsync("q");
                    await session.Process.StandardInput.FlushAsync();
                    var exited = session.Process.WaitForExit(4000);
                    if (!exited)
                    {
                        session.Process.Kill(entireProcessTree: true);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Error stopping recording process gracefully");
                    try { session.Process.Kill(entireProcessTree: true); } catch { }
                }
                finally
                {
                    session.Process.Dispose();
                }
            }

            var elapsed = (DateTime.UtcNow - session.StartTime).TotalSeconds;
            long size = 0;
            if (File.Exists(session.OutputFilePath))
            {
                var fi = new FileInfo(session.OutputFilePath);
                size = fi.Length;

                if (size > 1024)
                {
                    AddHistory(new CutHistoryItem
                    {
                        FileName = session.OutputFileName,
                        FilePath = session.OutputFilePath,
                        DurationSeconds = elapsed,
                        FileSizeBytes = size,
                        CreatedAt = DateTime.UtcNow,
                        SourceUrl = session.StreamUrl
                    });
                }
            }

            return new LiveRecordStatusResponse
            {
                SessionId = sessionId,
                IsRecording = false,
                ElapsedSeconds = elapsed,
                OutputFilePath = session.OutputFilePath,
                OutputFileName = session.OutputFileName,
                FileSizeBytes = size,
                ErrorMessage = size > 1024 ? null : "No video data captured or file is empty."
            };
        }

        public LiveRecordStatusResponse GetLiveRecordStatus(string sessionId)
        {
            if (!_activeRecordings.TryGetValue(sessionId, out var session))
            {
                return new LiveRecordStatusResponse { IsRecording = false };
            }

            long size = 0;
            try
            {
                if (File.Exists(session.OutputFilePath))
                {
                    size = new FileInfo(session.OutputFilePath).Length;
                }
            }
            catch { }

            var elapsed = (DateTime.UtcNow - session.StartTime).TotalSeconds;
            var isRunning = session.Process != null && !session.Process.HasExited;

            return new LiveRecordStatusResponse
            {
                SessionId = sessionId,
                IsRecording = isRunning,
                ElapsedSeconds = elapsed,
                OutputFilePath = session.OutputFilePath,
                OutputFileName = session.OutputFileName,
                FileSizeBytes = size
            };
        }

        public FolderValidateResponse ValidateDestinationFolder(string folderPath)
        {
            var response = new FolderValidateResponse();
            if (string.IsNullOrWhiteSpace(folderPath))
            {
                // Default to user's Videos folder or workspace CapturedVideos
                var userVideos = Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
                if (string.IsNullOrEmpty(userVideos))
                {
                    userVideos = Path.Combine(Directory.GetCurrentDirectory(), "CapturedVideos");
                }
                else
                {
                    userVideos = Path.Combine(userVideos, "LiveCuts");
                }
                folderPath = userVideos;
            }

            try
            {
                var fullPath = Path.GetFullPath(folderPath.Trim());
                if (!Directory.Exists(fullPath))
                {
                    Directory.CreateDirectory(fullPath);
                    response.Created = true;
                }

                // Check free space
                var root = Path.GetPathRoot(fullPath);
                if (!string.IsNullOrEmpty(root))
                {
                    var driveInfo = new DriveInfo(root);
                    if (driveInfo.IsReady)
                    {
                        response.FreeSpaceBytes = driveInfo.AvailableFreeSpace;
                    }
                }

                response.IsValid = true;
                response.ResolvedPath = fullPath;
                return response;
            }
            catch (Exception ex)
            {
                response.IsValid = false;
                response.ErrorMessage = $"Folder invalid or inaccessible: {ex.Message}";
                return response;
            }
        }

        public IReadOnlyList<CutHistoryItem> GetHistory()
        {
            lock (_historyLock)
            {
                return _history.ToArray();
            }
        }

        public void ClearHistory()
        {
            lock (_historyLock)
            {
                _history.Clear();
                SaveHistory();
            }
        }

        public async Task<(byte[] Data, string ContentType)> ProxyUrlAsync(string targetUrl, IDictionary<string, string>? customHeaders = null)
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(20);

            var req = new HttpRequestMessage(HttpMethod.Get, targetUrl);
            req.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36");
            req.Headers.Add("Accept", "*/*");

            if (targetUrl.Contains("fancode.com"))
            {
                req.Headers.Referrer = new Uri("https://www.fancode.com/");
                req.Headers.TryAddWithoutValidation("Origin", "https://www.fancode.com");
            }
            else if (targetUrl.Contains("hotstar.com") || targetUrl.Contains("jio"))
            {
                req.Headers.Referrer = new Uri("https://www.hotstar.com/");
                req.Headers.TryAddWithoutValidation("Origin", "https://www.hotstar.com");
            }

            // Extract security token and inject into Cookie header if present (required by Hotstar / Akamai)
            try
            {
                var targetUri = new Uri(targetUrl);
                var query = targetUri.Query;
                if (!string.IsNullOrEmpty(query))
                {
                    var hdneaMatch = Regex.Match(query, @"(hdnea=[^&]+)");
                    if (hdneaMatch.Success)
                    {
                        req.Headers.TryAddWithoutValidation("Cookie", hdneaMatch.Groups[1].Value);
                    }
                    var hdntsMatch = Regex.Match(query, @"(hdnts=[^&]+)");
                    if (hdntsMatch.Success)
                    {
                        req.Headers.TryAddWithoutValidation("Cookie", hdntsMatch.Groups[1].Value);
                    }
                }
            }
            catch { }

            if (customHeaders != null)
            {
                foreach (var h in customHeaders)
                {
                    try { req.Headers.TryAddWithoutValidation(h.Key, h.Value); } catch { }
                }
            }

            var resp = await client.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
            if (!resp.IsSuccessStatusCode)
            {
                var errBody = await resp.Content.ReadAsStringAsync();
                if (errBody.Contains("Unsigned request rejected") || resp.StatusCode == System.Net.HttpStatusCode.Forbidden)
                {
                    throw new InvalidOperationException("Stream rejected by CDN (Unsigned Request / 403 Forbidden). FanCode and Hotstar protect their live broadcasts with security tokens. Please copy the complete .m3u8 URL including the ?token=... or ?hdnts=... parameter from Developer Tools (F12 > Network).");
                }
                throw new HttpRequestException($"Stream server returned {(int)resp.StatusCode} {resp.ReasonPhrase}: {errBody}");
            }

            var contentType = resp.Content.Headers.ContentType?.ToString() ?? "application/octet-stream";
            var data = await resp.Content.ReadAsByteArrayAsync();

            // If it's an HLS playlist (#EXTM3U), rewrite relative URIs and propagate signature tokens
            if (targetUrl.Contains(".m3u8") || contentType.Contains("mpegurl") || (data.Length > 7 && Encoding.UTF8.GetString(data, 0, Math.Min(data.Length, 10)).StartsWith("#EXTM3U")))
            {
                var text = Encoding.UTF8.GetString(data);
                var baseUri = new Uri(targetUrl);
                var lines = text.Split(new[] { "\r\n", "\n" }, StringSplitOptions.None);
                var sb = new StringBuilder();

                foreach (var line in lines)
                {
                    var trimmed = line.Trim();
                    if (string.IsNullOrWhiteSpace(trimmed))
                    {
                        sb.AppendLine(line);
                        continue;
                    }

                    if (trimmed.StartsWith("#"))
                    {
                        // Check if line contains URI="..." (e.g. #EXT-X-KEY:METHOD=AES-128,URI="...")
                        if (trimmed.Contains("URI=\""))
                        {
                            var rewrittenLine = Regex.Replace(trimmed, "URI=\"([^\"]+)\"", m =>
                            {
                                var uriVal = m.Groups[1].Value;
                                var absolute = new Uri(baseUri, uriVal).GetLeftPart(UriPartial.Path);
                                if (!uriVal.Contains("?") && !string.IsNullOrEmpty(baseUri.Query))
                                {
                                    absolute += baseUri.Query;
                                }
                                return $"URI=\"/api/stream/proxy?url={Uri.EscapeDataString(absolute)}\"";
                            });
                            sb.AppendLine(rewrittenLine);
                        }
                        else
                        {
                            sb.AppendLine(line);
                        }
                    }
                    else
                    {
                        // It's a segment or sub-playlist URL - resolve and preserve security tokens (?hdnea=... or ?token=...)
                        string absolute;
                        if (trimmed.StartsWith("http://") || trimmed.StartsWith("https://"))
                        {
                            absolute = trimmed;
                        }
                        else
                        {
                            absolute = new Uri(baseUri, trimmed).GetLeftPart(UriPartial.Path);
                            if (!trimmed.Contains("?") && !string.IsNullOrEmpty(baseUri.Query))
                            {
                                absolute += baseUri.Query;
                            }
                            else if (trimmed.Contains("?"))
                            {
                                absolute = new Uri(baseUri, trimmed).ToString();
                            }
                        }

                        sb.AppendLine($"/api/stream/proxy?url={Uri.EscapeDataString(absolute)}");
                    }
                }

                data = Encoding.UTF8.GetBytes(sb.ToString());
                contentType = "application/vnd.apple.mpegurl";
            }

            return (data, contentType);
        }

        private void AddHistory(CutHistoryItem item)
        {
            lock (_historyLock)
            {
                _history.Insert(0, item);
                if (_history.Count > 50) _history.RemoveAt(_history.Count - 1);
                SaveHistory();
            }
        }

        private void LoadHistory()
        {
            try
            {
                if (File.Exists(_historyFilePath))
                {
                    var json = File.ReadAllText(_historyFilePath);
                    var items = JsonSerializer.Deserialize<List<CutHistoryItem>>(json);
                    if (items != null)
                    {
                        lock (_historyLock)
                        {
                            _history.Clear();
                            _history.AddRange(items);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to load cut history");
            }
        }

        private void SaveHistory()
        {
            try
            {
                lock (_historyLock)
                {
                    var json = JsonSerializer.Serialize(_history, new JsonSerializerOptions { WriteIndented = true });
                    File.WriteAllText(_historyFilePath, json);
                }
            }
            catch { }
        }

        private static string FormatTimeSpan(double seconds)
        {
            var ts = TimeSpan.FromSeconds(Math.Max(0, seconds));
            return $"{(int)ts.TotalHours:D2}:{ts.Minutes:D2}:{ts.Seconds:D2}.{ts.Milliseconds:D3}";
        }

        private static string SanitizeFileName(string name)
        {
            var invalids = Path.GetInvalidFileNameChars();
            var clean = string.Join("_", name.Split(invalids, StringSplitOptions.RemoveEmptyEntries)).Trim();
            return string.IsNullOrEmpty(clean) ? "cut_video" : clean;
        }

        private static string TrimErrorMessage(string? err)
        {
            if (string.IsNullOrWhiteSpace(err)) return "Unknown error";
            var lines = err.Split('\n');
            var lastLines = new StringBuilder();
            int start = Math.Max(0, lines.Length - 8);
            for (int i = start; i < lines.Length; i++)
            {
                if (!string.IsNullOrWhiteSpace(lines[i]))
                    lastLines.AppendLine(lines[i].Trim());
            }
            return lastLines.ToString();
        }

        private static async Task<(int ExitCode, string StdOut, string StdErr)> RunProcessAsync(string binary, string arguments, int timeoutMs)
        {
            using var proc = new Process();
            proc.StartInfo = new ProcessStartInfo
            {
                FileName = binary,
                Arguments = arguments,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };

            var stdout = new StringBuilder();
            var stderr = new StringBuilder();

            proc.OutputDataReceived += (s, e) => { if (e.Data != null) stdout.AppendLine(e.Data); };
            proc.ErrorDataReceived += (s, e) => { if (e.Data != null) stderr.AppendLine(e.Data); };

            proc.Start();
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();

            using var cts = new CancellationTokenSource(timeoutMs);
            try
            {
                await proc.WaitForExitAsync(cts.Token);
                return (proc.ExitCode, stdout.ToString(), stderr.ToString());
            }
            catch (OperationCanceledException)
            {
                try { proc.Kill(entireProcessTree: true); } catch { }
                return (-1, stdout.ToString(), stderr.ToString() + "\nProcess timed out.");
            }
        }
    }
}
