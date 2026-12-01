using System;
using System.Diagnostics;
using System.IO;
using LiveVideoCutter.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace LiveVideoCutter.Controllers
{
    [Authorize]
    public class HomeController : Controller
    {
        private readonly ILogger<HomeController> _logger;

        public HomeController(ILogger<HomeController> logger)
        {
            _logger = logger;
        }

        public IActionResult Index()
        {
            var myVideos = Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
            var defaultFolder = !string.IsNullOrEmpty(myVideos)
                ? Path.Combine(myVideos, "LiveCuts")
                : Path.Combine(Directory.GetCurrentDirectory(), "CapturedVideos");

            try
            {
                if (!Directory.Exists(defaultFolder))
                {
                    Directory.CreateDirectory(defaultFolder);
                }
            }
            catch
            {
                // Fallback for restricted cloud containers
                defaultFolder = Path.Combine(Path.GetTempPath(), "LiveCuts");
                try { Directory.CreateDirectory(defaultFolder); } catch { }
            }

            ViewBag.DefaultDestinationFolder = defaultFolder;
            ViewBag.UserName = User.Identity?.Name ?? "admin";
            return View();
        }

        [AllowAnonymous]
        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }
    }
}
