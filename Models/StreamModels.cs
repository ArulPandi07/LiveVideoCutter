using System;
using System.Collections.Generic;

namespace LiveVideoCutter.Models
{
    public class ResolveRequest
    {
        public string Url { get; set; } = string.Empty;
        public Dictionary<string, string>? Headers { get; set; }
    }

    public class ResolveResponse
    {
        public bool Success { get; set; }
        public string StreamUrl { get; set; } = string.Empty;
        public string OriginalUrl { get; set; } = string.Empty;
        public string StreamType { get; set; } = "hls"; // hls, dash, direct, youtube
        public string Title { get; set; } = string.Empty;
        public bool IsLive { get; set; } = true;
        public string? ErrorMessage { get; set; }
    }

    public class CutRequest
    {
        public string StreamUrl { get; set; } = string.Empty;
        public double StartSeconds { get; set; }
        public double EndSeconds { get; set; }
        public string DestinationFolder { get; set; } = string.Empty;
        public string? OutputFileName { get; set; }
        public bool AccurateCut { get; set; } = false; // fast copy vs re-encode
    }

    public class CutResponse
    {
        public bool Success { get; set; }
        public string? OutputFilePath { get; set; }
        public string? OutputFileName { get; set; }
        public double DurationSeconds { get; set; }
        public long FileSizeBytes { get; set; }
        public string? ErrorMessage { get; set; }
    }

    public class LiveRecordStartRequest
    {
        public string StreamUrl { get; set; } = string.Empty;
        public string DestinationFolder { get; set; } = string.Empty;
        public string? OutputFileName { get; set; }
    }

    public class LiveRecordStopRequest
    {
        public string SessionId { get; set; } = string.Empty;
    }

    public class LiveRecordStatusResponse
    {
        public string SessionId { get; set; } = string.Empty;
        public bool IsRecording { get; set; }
        public double ElapsedSeconds { get; set; }
        public string? OutputFilePath { get; set; }
        public string? OutputFileName { get; set; }
        public long FileSizeBytes { get; set; }
        public string? ErrorMessage { get; set; }
    }

    public class FolderValidateRequest
    {
        public string FolderPath { get; set; } = string.Empty;
    }

    public class FolderValidateResponse
    {
        public bool IsValid { get; set; }
        public bool Created { get; set; }
        public string ResolvedPath { get; set; } = string.Empty;
        public long FreeSpaceBytes { get; set; }
        public string? ErrorMessage { get; set; }
    }

    public class CutHistoryItem
    {
        public string Id { get; set; } = Guid.NewGuid().ToString("N");
        public string FileName { get; set; } = string.Empty;
        public string FilePath { get; set; } = string.Empty;
        public double DurationSeconds { get; set; }
        public long FileSizeBytes { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public string SourceUrl { get; set; } = string.Empty;
    }
}
