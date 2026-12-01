using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using LiveVideoCutter.Models;
using LiveVideoCutter.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LiveVideoCutter.Controllers
{
    [ApiController]
    [Route("api")]
    [Authorize]
    public class ApiController : ControllerBase
    {
        private readonly IStreamService _streamService;

        public ApiController(IStreamService streamService)
        {
            _streamService = streamService;
        }

        [HttpPost("stream/resolve")]
        public async Task<IActionResult> ResolveStream([FromBody] ResolveRequest request)
        {
            var result = await _streamService.ResolveStreamAsync(request);
            return Ok(result);
        }

        [HttpPost("stream/cut")]
        public async Task<IActionResult> CutStream([FromBody] CutRequest request)
        {
            var result = await _streamService.CutStreamAsync(request);
            return Ok(result);
        }

        [HttpPost("stream/live-record/start")]
        public async Task<IActionResult> StartLiveRecord([FromBody] LiveRecordStartRequest request)
        {
            var result = await _streamService.StartLiveRecordAsync(request);
            return Ok(result);
        }

        [HttpPost("stream/live-record/stop")]
        public async Task<IActionResult> StopLiveRecord([FromBody] LiveRecordStopRequest request)
        {
            var result = await _streamService.StopLiveRecordAsync(request.SessionId);
            return Ok(result);
        }

        [HttpGet("stream/live-record/status")]
        public IActionResult GetLiveRecordStatus([FromQuery] string sessionId)
        {
            var result = _streamService.GetLiveRecordStatus(sessionId);
            return Ok(result);
        }

        [HttpPost("folder/validate")]
        public IActionResult ValidateFolder([FromBody] FolderValidateRequest request)
        {
            var result = _streamService.ValidateDestinationFolder(request.FolderPath);
            return Ok(result);
        }

        [HttpGet("folder/defaults")]
        public IActionResult GetDefaultFolders()
        {
            var list = new List<object>();

            var myVideos = Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
            if (!string.IsNullOrEmpty(myVideos))
            {
                list.Add(new { Label = "Videos / LiveCuts", Path = Path.Combine(myVideos, "LiveCuts") });
            }

            var desktop = Environment.GetFolderPath(Environment.SpecialFolder.Desktop);
            if (!string.IsNullOrEmpty(desktop))
            {
                list.Add(new { Label = "Desktop / CapturedVideos", Path = Path.Combine(desktop, "CapturedVideos") });
            }

            var appDir = Path.Combine(Directory.GetCurrentDirectory(), "CapturedVideos");
            list.Add(new { Label = "Application / CapturedVideos", Path = appDir });

            return Ok(list);
        }

        [HttpGet("history")]
        public IActionResult GetHistory()
        {
            var items = _streamService.GetHistory();
            return Ok(items);
        }

        [HttpPost("history/clear")]
        public IActionResult ClearHistory()
        {
            _streamService.ClearHistory();
            return Ok(new { success = true });
        }

        [HttpGet("stream/proxy")]
        [AllowAnonymous] // Allow video elements or player to fetch proxied chunks
        public async Task<IActionResult> ProxyStream([FromQuery] string url)
        {
            var rawQuery = Request.QueryString.Value;
            if (!string.IsNullOrEmpty(rawQuery) && rawQuery.StartsWith("?url="))
            {
                url = Uri.UnescapeDataString(rawQuery.Substring(5));
            }

            if (string.IsNullOrWhiteSpace(url))
            {
                return BadRequest("Missing url parameter");
            }

            try
            {
                var (data, contentType) = await _streamService.ProxyUrlAsync(url);
                Response.Headers.Append("Access-Control-Allow-Origin", "*");
                Response.Headers.Append("Access-Control-Allow-Methods", "GET, OPTIONS");
                Response.Headers.Append("Access-Control-Allow-Headers", "*");
                return File(data, contentType);
            }
            catch (Exception ex)
            {
                Response.Headers.Append("Access-Control-Allow-Origin", "*");
                return StatusCode(502, new { error = ex.Message });
            }
        }

        [HttpGet("video/download")]
        public IActionResult DownloadVideo([FromQuery] string filePath)
        {
            if (string.IsNullOrWhiteSpace(filePath) || !System.IO.File.Exists(filePath))
            {
                return NotFound("Video file not found.");
            }

            var fileName = Path.GetFileName(filePath);
            var stream = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read);
            return File(stream, "video/mp4", fileName, enableRangeProcessing: true);
        }

        [HttpPost("video/open-folder")]
        public IActionResult OpenFolder([FromBody] FolderValidateRequest request)
        {
            if (!OperatingSystem.IsWindows() || string.IsNullOrWhiteSpace(request.FolderPath) || !Directory.Exists(request.FolderPath))
            {
                return Ok(new { success = false, message = "Folder not found or not on Windows" });
            }

            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "explorer.exe",
                    Arguments = $"\"{request.FolderPath}\"",
                    UseShellExecute = true
                });
                return Ok(new { success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }
    }
}
