using System.Collections.Generic;
using System.Threading.Tasks;
using LiveVideoCutter.Models;

namespace LiveVideoCutter.Services
{
    public interface IStreamService
    {
        Task<ResolveResponse> ResolveStreamAsync(ResolveRequest request);
        Task<CutResponse> CutStreamAsync(CutRequest request);
        Task<LiveRecordStatusResponse> StartLiveRecordAsync(LiveRecordStartRequest request);
        Task<LiveRecordStatusResponse> StopLiveRecordAsync(string sessionId);
        LiveRecordStatusResponse GetLiveRecordStatus(string sessionId);
        FolderValidateResponse ValidateDestinationFolder(string folderPath);
        IReadOnlyList<CutHistoryItem> GetHistory();
        void ClearHistory();
        Task<(byte[] Data, string ContentType)> ProxyUrlAsync(string targetUrl, IDictionary<string, string>? customHeaders = null);
    }
}
