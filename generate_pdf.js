const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const doc = new PDFDocument({ margin: 40, size: 'A4' });
const outputPath = path.join(__dirname, 'LiveVideoCutter_Complete_Guide.pdf');
const stream = fs.createWriteStream(outputPath);
doc.pipe(stream);

// Primary Colors
const brandBlue = '#2563eb';
const darkNavy = '#0f172a';
const textSlate = '#334155';
const lightBg = '#f8fafc';
const borderGray = '#cbd5e1';

// Header Banner
doc.rect(40, 40, 515, 75).fill(darkNavy);
doc.rect(40, 40, 8, 75).fill(brandBlue);

doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold')
   .text('LIVE VIDEO CUTTER STUDIO', 60, 52);
doc.fillColor('#94a3b8').fontSize(10).font('Helvetica')
   .text('Complete Technical Architecture, Operational Guide & FAQ Documentation', 60, 78);
doc.fillColor('#38bdf8').fontSize(9).font('Helvetica-Bold')
   .text('PUBLIC LIVE CLOUD ACCESS: https://critics-jeremy-horizon-prescription.trycloudflare.com', 60, 94);

doc.moveDown(3);

// Section 1: Executive Overview
doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('1. Executive Overview & Mission');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

doc.fillColor(textSlate).fontSize(9.5).font('Helvetica').text(
  'Live Video Cutter Studio is an enterprise-grade live stream trimming and capturing platform built from the ground up without any paid or 3rd-party commercial SDKs (e.g., VisioForge). The software enables content creators, sports editors, and analysts to load live streaming video URLs (JioHotstar, FanCode, YouTube Live, MPEG-DASH, HLS, MP4), scrub through live sliding-window buffers, and cut high-definition video clips losslessly in seconds directly to their local disk.'
);
doc.moveDown(1);

// Section 2: Technology Stack & Architecture
doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('2. Technology Stack & System Architecture');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

const techItems = [
  ['ASP.NET Core 9.0 (.NET 9 LTS)', 'High-throughput backend powering stream resolution, API routing, cookie authentication, folder management, and chunk stream proxying.'],
  ['FFmpeg 9.1 Demuxing Engine', 'Lossless packet copying (-c copy) and ultrafast libx264 re-encoding for microsecond frame accuracy and MP4 container encapsulation.'],
  ['yt-dlp Stream Extractor', 'Interrogates protected platform manifests (YouTube Live, etc.) and resolves dynamic .m3u8 / .mpd playlists on the fly.'],
  ['Cloudflare Tunnel (Edge CDN)', 'Zero-trust global HTTPS tunneling that securely exposes the local studio instance to any internet user with automatic SSL.'],
  ['Client Playback (Hls.js / Dash.js)', 'Client-side adaptive bitrate switching, sub-second buffer manipulation, timeline scrubbing, and custom SVG controls.'],
  ['Glassmorphic Responsive Studio', 'Zero-scroll 100vh layout with Dark/Light modes, 6 accent palettes, and responsive design across Desktop, Tablet, and Mobile.']
];

techItems.forEach(([title, desc]) => {
  doc.fillColor(darkNavy).fontSize(10).font('Helvetica-Bold').text(`*  ${title}: `, { continued: true });
  doc.fillColor(textSlate).fontSize(9.5).font('Helvetica').text(desc);
  doc.moveDown(0.4);
});
doc.moveDown(0.8);

// Section 3: Credentials & Access
doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('3. Deployment & Access Information');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

doc.rect(40, doc.y, 515, 55).fill(lightBg).stroke(borderGray);
const boxY = doc.y + 8;
doc.fillColor(darkNavy).fontSize(10).font('Helvetica-Bold').text('Public HTTPS URL: ', 50, boxY, { continued: true });
doc.fillColor(brandBlue).font('Helvetica').text('https://critics-jeremy-horizon-prescription.trycloudflare.com');

doc.fillColor(darkNavy).font('Helvetica-Bold').text('Local Host URL:   ', 50, boxY + 16, { continued: true });
doc.fillColor(textSlate).font('Helvetica').text('http://localhost:5106');

doc.fillColor(darkNavy).font('Helvetica-Bold').text('Credentials:      ', 50, boxY + 32, { continued: true });
doc.fillColor(textSlate).font('Helvetica').text('Username: admin    |    Password: admin@9361');

doc.y = boxY + 50;
doc.moveDown(1.5);

// PAGE 2: User Guide & Instructions
doc.addPage();

doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('4. Step-by-Step User Instructions');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

const steps = [
  ['Step 1: Sign in with Administrative Credentials', 'Navigate to the URL. Use username "admin" and password "admin@9361". Click "Sign In to Studio".'],
  ['Step 2: Stream URL Loading & Clipboard Paste', 'Paste any live stream URL into the top bar. For protected streams (JioHotstar or FanCode), open Developer Tools (F12) -> Network -> filter by "m3u8" or "master" -> right-click row -> Copy -> Copy URL. Click the "Paste" button in the studio to preserve long signed tokens without truncation.'],
  ['Step 3: Setting Start (In) and End (Out) Marks', 'Play or scrub the video to your start point and click "Set In" (or press "[" / "I"). Scrub to the highlight conclusion and click "Set Out" (or press "]" / "O"). The selected cut duration updates live on the banner.'],
  ['Step 4: Executing Instant Lossless Video Cuts', 'Optionally enter a custom file name. Click "Cut & Save to Destination Folder". The FFmpeg backend pulls the exact time window, packages it as an MP4, and saves it into your designated folder (default: C:\\Users\\Admin\\Videos\\LiveCuts).'],
  ['Step 5: Background Live Stream Recording', 'For real-time continuous capture, click the "Live Recorder" tab. Click "Start Live Recording" to monitor the stream live. Click "Stop & Save Clip" when done to seal the MP4 file instantly.'],
  ['Step 6: Saved Clips Management & Browser Download', 'All saved clips appear in the "Saved Clips" feed. Users can click "Preview" to watch the clip in a modal, or click "Download" to fetch the MP4 file directly through their browser on any device.']
];

steps.forEach(([title, desc]) => {
  doc.fillColor(darkNavy).fontSize(10.5).font('Helvetica-Bold').text(title);
  doc.fillColor(textSlate).fontSize(9.5).font('Helvetica').text(desc);
  doc.moveDown(0.5);
});

doc.moveDown(0.8);

// Section 5: Keyboard Shortcuts Reference
doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('5. Studio Keyboard Shortcuts');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

const shortcuts = [
  ['Space', 'Play / Pause Video'],
  ['L', 'Jump to Live Edge (Edge Sync)'],
  ['Left / Right Arrow', 'Seek backward / forward 5 seconds'],
  ['Shift + Left / Right', 'Seek backward / forward 10 seconds'],
  ['Ctrl + Left / Right', 'Seek backward / forward 1 second'],
  ['Comma (,) / Period (.)', 'Step one frame backward / forward'],
  ['[ or I', 'Set Start Mark (In Point)'],
  ['] or O', 'Set End Mark (Out Point)'],
  ['F', 'Toggle Studio Fullscreen Mode'],
  ['M', 'Mute / Unmute Audio Track']
];

shortcuts.forEach(([key, action]) => {
  doc.fillColor(darkNavy).fontSize(9.5).font('Helvetica-Bold').text(key.padEnd(25), { continued: true });
  doc.fillColor(textSlate).font('Helvetica').text(action);
});

// PAGE 3: Technical Details, FAQ & Extras
doc.addPage();

doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('6. Frequently Asked Questions (FAQ)');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

const faqs = [
  ['Q: How is the video cut so fast (1-2 seconds)?', 'A: By default, the application runs a lossless stream copy (-c copy). Rather than decompressing and re-encoding millions of pixels, it slices the raw H.264/AAC packets directly and wraps them into an MP4 container, resulting in near-instant processing with 0% quality degradation.'],
  ['Q: What if I need microsecond frame accuracy?', 'A: Check the "Re-encode" toggle on the trimmer panel. When enabled, the engine performs ultrafast libx264 encoding to cut precisely on the chosen exact timestamp, even if it falls between source keyframes.'],
  ['Q: How does the system handle Hotstar & FanCode token protection?', 'A: Cloud CDNs (Google Edge Cache & Akamai) reject requests lacking cryptographic token signatures (e.g., hdnea=... or hdnts=...). The built-in backend proxy intercepts manifest requests, parses security tokens, and injects both query parameters and Cookie headers into every subsequent video chunk request.'],
  ['Q: Is any commercial or proprietary SDK required?', 'A: No. Unlike VisioForge or proprietary encoder licenses, Live Video Cutter relies 100% on open, royalty-free, enterprise-proven tools (FFmpeg, yt-dlp, Hls.js, Dash.js, ASP.NET Core) with zero recurring licensing costs.'],
  ['Q: Can multiple users access the studio simultaneously?', 'A: Yes. The ASP.NET Core backend is asynchronous and multi-threaded, handling concurrent users, independent playback sessions, and parallel background live recordings without blocking.']
];

faqs.forEach(([q, a]) => {
  doc.fillColor(darkNavy).fontSize(10).font('Helvetica-Bold').text(q);
  doc.fillColor(textSlate).fontSize(9.5).font('Helvetica').text(a);
  doc.moveDown(0.6);
});

doc.moveDown(1);
doc.fillColor(brandBlue).fontSize(14).font('Helvetica-Bold').text('7. Extras & Customization');
doc.rect(40, doc.y + 2, 515, 1.5).fill(borderGray);
doc.moveDown(0.8);

doc.fillColor(textSlate).fontSize(9.5).font('Helvetica').text(
  '- Studio Themes: Switch effortlessly between Dark Mode and macOS/Figma-style Light Mode.\n' +
  '- 6 Palette Accents: Choose between Cyber Blue, Emerald Glow, Sunset Crimson, Neon Purple, Golden Amber, or Electric Cyan.\n' +
  '- Non-Scrollable Layout: Form-factor optimized to fit laptop screens, tablets, and desktop monitors seamlessly without window scrolling.\n' +
  '- Browser Download API: Users outside the host network can click "Download" to fetch their cut videos over HTTPS.'
);

doc.moveDown(2);
doc.rect(40, doc.y, 515, 30).fill(lightBg);
doc.fillColor('#94a3b8').fontSize(9).font('Helvetica')
   .text('Live Video Cutter Studio | Project Technical Documentation | Generated 2026', 50, doc.y + 10);

doc.end();

stream.on('finish', () => {
  console.log('PDF generated successfully at ' + outputPath);
});
