using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using Threading = System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("NAI 取景台")]
[assembly: AssemblyProduct("NAI 取景台")]
[assembly: AssemblyVersion("2.1.0.0")]
[assembly: AssemblyCopyright("Copyright (c) 2027 NAI Viewfinder contributors")]
[assembly: AssemblyDescription("NAI Viewfinder - Original code: MITNC-1.0. See LICENSE and third-party notices.")]

internal static class Host
{
    internal const string Title = "NAI 取景台 2.1";
    internal const string BrowserFlags = "--no-first-run --disable-background-networking " +
        "--disable-sync --disable-component-update --host-resolver-rules=\"MAP * ~NOTFOUND\"";
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Runtime = Path.Combine(Root, "runtime");
    internal static readonly string Page = Path.Combine(Root, "NAI取景台.html");
    internal static readonly string Home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NAI-Viewfinder-Public");
    internal static readonly string TestDir = Path.GetFullPath(Path.Combine(Root, "..", "_temp", "hosttest"));
    internal static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
    internal static bool Testing, PageReady, ExitRequested;
    internal static string TestMode = "window";
    internal static string Profile;

    [STAThread]
    static int Main(string[] args)
    {
        Testing = args.Length == 1 && args[0] == "--self-test";
        if (args.Length >= 2 && args[0] == "--self-test")
        {
            if (args.Length != 2 || Array.IndexOf(new[] { "window", "page", "shortcut", "repeat", "startup" }, args[1]) < 0)
                return 2;
            TestMode = args[1];
            Testing = true;
        }
        try
        {
            // Each Windows session, user and edition owns a separate activation signal.
            // The signal retains a second launch even while the first window is loading.
            string account;
            using (var user = System.Security.Principal.WindowsIdentity.GetCurrent()) account = user.User.Value;
            var scope = @"Local\" + Path.GetFileName(Home) + "." + account;
            if (Testing) scope += ".Test." + (TestMode == "repeat" ? "repeat" : Guid.NewGuid().ToString("N"));
            bool first;
            using (var wake = new Threading.EventWaitHandle(false, Threading.EventResetMode.AutoReset, scope, out first))
            {
                if (!first)
                {
                    wake.Set();
                    return 0;
                }
                return StartHost(wake);
            }
        }
        catch (Exception error)
        {
            return ShowFailure(error);
        }
    }

    static int StartHost(Threading.EventWaitHandle wake)
    {
        if (Testing)
        {
            Directory.CreateDirectory(TestDir);
            WriteReport(new { ok = false, stage = "starting", pid = Process.GetCurrentProcess().Id });
            Profile = Path.Combine(TestDir, "profile-" + Guid.NewGuid().ToString("N"));
        }
        else Profile = Path.Combine(Home, "WebView2");

        if (!File.Exists(Page))
            throw new FileNotFoundException("请将「NAI取景台.html」与启动程序放在同一文件夹中。");

        AppDomain.CurrentDomain.AssemblyResolve += ResolveSdk;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        try { return RunWebView(wake); }
        catch (Exception)
        {
            // A normal exit, a lost renderer or a late teardown exception must
            // never start a new browser after the window has been closed.
            if (ExitRequested && !Testing) return 0;
            if (Testing || PageReady || !OpenEdge()) throw;
            return 0;
        }
    }

    static int ShowFailure(Exception error)
    {
        if (Testing)
        {
            try { WriteReport(new { ok = false, error = error.ToString() }); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        else
        {
            MessageBox.Show("打开取景台时遇到问题。\n" + error.GetBaseException().Message +
                "\n\n也可以用浏览器直接打开同目录的 NAI取景台.html。", Title,
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
        return 1;
    }

    static Assembly ResolveSdk(object sender, ResolveEventArgs e)
    {
        var name = new AssemblyName(e.Name).Name;
        if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
        return Assembly.LoadFrom(Path.Combine(Runtime, name + ".dll"));
    }

    // ResolveSdk must be registered before the JIT encounters WebView2 types.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static int RunWebView(Threading.EventWaitHandle wake)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(Runtime);
        using (var form = new Viewfinder(wake))
        {
            Application.Run(form);
            if (form.Failure != null) throw form.Failure;
            return (!Testing || form.TestPassed) ? 0 : 1;
        }
    }

    internal static void WriteReport(object value)
    {
        File.WriteAllText(Path.Combine(TestDir, "result.json"), Json.Serialize(value), new UTF8Encoding(false));
    }

    static bool OpenEdge()
    {
        foreach (var folder in new[] { Environment.SpecialFolder.ProgramFilesX86,
            Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.LocalApplicationData })
        {
            var root = Environment.GetFolderPath(folder);
            if (string.IsNullOrEmpty(root)) continue;
            var exe = Path.Combine(root, @"Microsoft\Edge\Application\msedge.exe");
            if (!File.Exists(exe)) continue;
            var start = new ProcessStartInfo(exe, BrowserFlags + " --disable-background-mode --disable-extensions --no-default-browser-check" +
                " --user-data-dir=\"" + Path.Combine(Home, "Edge") + "\" --app=\"" + new Uri(Page).AbsoluteUri + "\"")
                { UseShellExecute = false, WorkingDirectory = Root };
            try { using (var process = Process.Start(start)) return process != null; }
            catch (System.ComponentModel.Win32Exception) { }
        }
        return false;
    }
}

internal sealed class Viewfinder : Form
{
    const string Origin = "https://nai-viewfinder-public.invalid/";
    const string Url = Origin + "index.html";
    const string SrcDoc = "about:srcdoc";
    const string Headers = "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n" +
        "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n" +
        "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src data: blob:; font-src data:; connect-src blob: data:; worker-src blob:; " +
        "frame-src 'self' about:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\r\n";
    readonly string placement = Path.Combine(Host.Home, "window.json");
    readonly Timer timeout = new Timer { Interval = 45000 };
    readonly Label loading;
    WebView2 web;
    bool closing, closeReady, loaded, lastMaximized;
    int reactivations;
    Threading.RegisteredWaitHandle wakeListener;
    int dpi;
    internal Exception Failure;
    internal bool TestPassed;

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point pt, uint flags);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr monitor, int type, out int x, out int y);

    protected override bool ShowWithoutActivation { get { return Host.Testing; } }

    internal Viewfinder(Threading.EventWaitHandle wake)
    {
        Text = Host.Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(20, 24, 31);
        AutoScaleMode = AutoScaleMode.None;
        StartPosition = FormStartPosition.Manual;
        if (Host.Testing) { ShowInTaskbar = false; Opacity = 0; }
        RestoreWindow();
        loading = new Label {
            Text = "正在打开取景台…", TextAlign = ContentAlignment.MiddleCenter,
            Dock = DockStyle.Fill, ForeColor = Color.FromArgb(178, 197, 203),
            Font = new Font("Microsoft YaHei UI", 11f)
        };
        Controls.Add(loading);
        Shown += (s, e) => {
            wakeListener = Threading.ThreadPool.RegisterWaitForSingleObject(wake,
                (state, expired) => {
                    try { BeginInvoke(new Action(Reactivate)); }
                    catch (InvalidOperationException) { /* Window already released. */ }
                }, null, Threading.Timeout.Infinite, false);
        };
        Shown += Start;
        timeout.Tick += (s, e) => Fail(new TimeoutException("本地窗口启动超时。"));
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        if (SystemInformation.HighContrast) return;
        int dark = 1, rounded = 2, caption = ColorTranslator.ToWin32(BackColor);
        if (DwmSetWindowAttribute(Handle, 20, ref dark, 4) != 0)
            DwmSetWindowAttribute(Handle, 19, ref dark, 4);
        DwmSetWindowAttribute(Handle, 33, ref rounded, 4);
        DwmSetWindowAttribute(Handle, 35, ref caption, 4);
    }

    int ScalePx(int px) { return (int)Math.Round(px * dpi / 96.0); }

    void SetMinimum(Rectangle work)
    {
        MinimumSize = new Size(Math.Min(ScalePx(980), work.Width), Math.Min(ScalePx(650), work.Height));
    }

    void RestoreWindow()
    {
        int[] saved = null;
        if (!Host.Testing && File.Exists(placement))
        {
            try
            {
                var values = Host.Json.Deserialize<int[]>(File.ReadAllText(placement));
                if (values != null && values.Length == 6 && values[2] > 0 && values[2] <= 50000 &&
                    values[3] > 0 && values[3] <= 50000 && values[4] >= 48 && values[4] <= 960)
                    saved = values;
            }
            catch (Exception) { /* A missing or unreadable preference is non-fatal. */ }
        }
        var area = (saved == null ? Screen.PrimaryScreen :
            Screen.FromRectangle(new Rectangle(saved[0], saved[1], saved[2], saved[3]))).WorkingArea;
        int yDpi;
        var monitor = MonitorFromPoint(new Point(area.Left + 1, area.Top + 1), 2);
        if (GetDpiForMonitor(monitor, 0, out dpi, out yDpi) != 0 || dpi < 48) dpi = 96;
        SetMinimum(area);
        var target = SizeFromClientSize(new Size(ScalePx(1500), ScalePx(960)));
        int width = saved == null ? Math.Min(target.Width, area.Width - ScalePx(40)) : saved[2] * dpi / saved[4];
        int height = saved == null ? Math.Min(target.Height, area.Height - ScalePx(36)) : saved[3] * dpi / saved[4];
        width = Math.Min(area.Width, Math.Max(MinimumSize.Width, width));
        height = Math.Min(area.Height, Math.Max(MinimumSize.Height, height));
        int x = saved == null ? area.Left + (area.Width - width) / 2 : saved[0];
        int y = saved == null ? area.Top + (area.Height - height) / 2 : saved[1];
        Bounds = new Rectangle(Math.Max(area.Left, Math.Min(x, area.Right - width)),
            Math.Max(area.Top, Math.Min(y, area.Bottom - height)), width, height);
        lastMaximized = saved == null ? area.Width < ScalePx(1250) || area.Height < ScalePx(760) : saved[5] == 1;
        if (!Host.Testing && lastMaximized) WindowState = FormWindowState.Maximized;
    }

    protected override void WndProc(ref Message m)
    {
        const int WM_DPICHANGED = 0x02E0;
        if (m.Msg == WM_DPICHANGED)
        {
            dpi = m.WParam.ToInt32() & 0xffff;
            int[] r = new int[4];
            Marshal.Copy(m.LParam, r, 0, 4);
            var next = Rectangle.FromLTRB(r[0], r[1], r[2], r[3]);
            SetMinimum(Screen.FromRectangle(next).WorkingArea);
            base.WndProc(ref m);
            if (WindowState == FormWindowState.Normal) Bounds = next;
            return;
        }
        base.WndProc(ref m);
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        if (WindowState != FormWindowState.Minimized) lastMaximized = WindowState == FormWindowState.Maximized;
    }

    void Reactivate()
    {
        if (closing || IsDisposed) return;
        reactivations++;
        if (Host.Testing) return;
        if (WindowState == FormWindowState.Minimized)
            WindowState = lastMaximized ? FormWindowState.Maximized : FormWindowState.Normal;
        Show();
        Activate();
        if (loaded && web != null && !web.IsDisposed) web.Focus();
    }

    void RequestExit()
    {
        // WebView2 events cannot synchronously dispose their own controller.
        if (closing || IsDisposed || !IsHandleCreated) return;
        Host.ExitRequested = true;
        BeginInvoke(new Action(() => { if (!closing && !IsDisposed) Close(); }));
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.W)) { RequestExit(); return true; }
        return base.ProcessCmdKey(ref msg, keyData);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (e.Cancel) return;
        if (closing)
        {
            e.Cancel = !closeReady && e.CloseReason == CloseReason.UserClosing;
            return;
        }
        closing = true;
        if (Failure == null) Host.ExitRequested = true;
        timeout.Stop();
        if (!Host.Testing && loaded) SavePlacement();
        if (e.CloseReason == CloseReason.UserClosing && loaded && Failure == null &&
            web != null && !web.IsDisposed)
        {
            // Save the last in-progress edit without blocking the UI thread on a
            // suspended renderer. Repeated clicks share this single close request.
            e.Cancel = true;
            BeginInvoke(new Action(FinishClose));
        }
        else closeReady = true;
    }

    async void FinishClose()
    {
        try
        {
            var core = web.CoreWebView2;
            if (core != null)
            {
                var save = core.ExecuteScriptAsync("window.dispatchEvent(new Event('nai-viewfinder-save'))");
                if (await Task.WhenAny(save, Task.Delay(300)) == save) await save;
            }
        }
        catch (Exception) { /* A closed or crashed renderer cannot acknowledge a save. */ }
        finally
        {
            closeReady = true;
            if (!IsDisposed && IsHandleCreated) Close();
        }
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        closing = closeReady = true;
        if (wakeListener != null) { wakeListener.Unregister(null); wakeListener = null; }
        timeout.Dispose();
        try
        {
            // Disposing this control closes its WebView2 controller, including
            // the child frame. Never stop another application by process name.
            if (web != null && !web.IsDisposed) web.Dispose();
        }
        catch (COMException) { }
        catch (InvalidOperationException) { }
        finally { base.OnFormClosed(e); }
    }

    void SavePlacement()
    {
        var b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        try
        {
            File.WriteAllText(placement, Host.Json.Serialize(new[] {
                b.X, b.Y, b.Width, b.Height, dpi, lastMaximized ? 1 : 0 }));
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    void Fail(Exception e)
    {
        if (closing || Host.ExitRequested || IsDisposed || Failure != null) return;
        Failure = e;
        timeout.Stop();
        BeginInvoke(new Action(Close));
    }

    async void Start(object sender, EventArgs args)
    {
        try
        {
            timeout.Start();
            if (Host.Testing && Host.TestMode == "startup")
            {
                TestPassed = true;
                Host.WriteReport(new { ok = true, stage = "startup" });
                RequestExit();
                return;
            }
            var options = new CoreWebView2EnvironmentOptions {
                AdditionalBrowserArguments = Host.BrowserFlags + (Host.Testing ?
                    " --disable-backgrounding-occluded-windows --disable-background-timer-throttling" +
                    " --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion" : "")
            };
            var env = await CoreWebView2Environment.CreateAsync(null, Host.Profile, options);
            if (closing) return;
            web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
            web.KeyDown += (s, e) => {
                if (e.KeyData == (Keys.Control | Keys.W))
                {
                    e.Handled = e.SuppressKeyPress = true;
                    RequestExit();
                }
            };
            Controls.Add(web);
            await web.EnsureCoreWebView2Async(env);
            if (closing) return;
            web.AllowExternalDrop = true;
            var core = web.CoreWebView2;
            Configure(core);
            await core.AddScriptToExecuteOnDocumentCreatedAsync((Host.Testing ? TestGuard : "") + Bridge);
            if (closing) return;
            core.Navigate(Url);
        }
        catch (Exception e) { Fail(e); }
    }

    static bool IsPage(string uri) { return uri == Url || uri.StartsWith(Url + "#", StringComparison.Ordinal); }
    static bool IsBlob(string uri) { return uri.StartsWith("blob:" + Origin, StringComparison.Ordinal); }

    void Configure(CoreWebView2 core)
    {
        var settings = core.Settings;
        settings.IsStatusBarEnabled = false;
        settings.AreDevToolsEnabled = false;
        settings.AreHostObjectsAllowed = false;
        settings.AreBrowserAcceleratorKeysEnabled = false;
        settings.AreDefaultContextMenusEnabled = false;
        settings.IsWebMessageEnabled = true;
        settings.IsGeneralAutofillEnabled = false;
        settings.IsPasswordAutosaveEnabled = false;
        settings.IsSwipeNavigationEnabled = false;
        settings.IsZoomControlEnabled = false;
        settings.IsPinchZoomEnabled = false;
        core.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Dark;
        core.NavigationStarting += (s, e) => { if (!IsPage(e.Uri)) e.Cancel = true; };
        // The sandboxed console is created by the page via iframe.srcdoc only.
        core.FrameNavigationStarting += (s, e) => { if (e.Uri != SrcDoc) e.Cancel = true; };
        core.NewWindowRequested += (s, e) => e.Handled = true;
        core.WindowCloseRequested += (s, e) => RequestExit();
        core.LaunchingExternalUriScheme += (s, e) => e.Cancel = true;
        core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
            CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += ProvidePage;
        core.DownloadStarting += SaveExport;
        core.WebMessageReceived += CopyText;
        core.NavigationCompleted += Loaded;
        core.ProcessFailed += (s, e) => {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                Fail(new InvalidOperationException("取景台的网页进程已退出。"));
        };
    }

    // Intercept the sole document at a stable secure origin. No folder is exposed.
    void ProvidePage(object sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var env = web.CoreWebView2.Environment;
        var uri = e.Request.Uri;
        if (uri == SrcDoc && e.ResourceContext == CoreWebView2WebResourceContext.Document) return;
        if (IsBlob(uri) || uri.StartsWith("data:", StringComparison.Ordinal)) return;
        if (IsPage(uri) && e.Request.Method == "GET")
        {
            try
            {
                var body = new MemoryStream(File.ReadAllBytes(Host.Page), false);
                e.Response = env.CreateWebResourceResponse(body, 200, "OK", Headers);
                return;
            }
            catch (Exception ex) { Fail(ex); }
        }
        e.Response = uri == Origin + "favicon.ico" ? env.CreateWebResourceResponse(null, 204, "No Content", "") :
            env.CreateWebResourceResponse(null, 403, "Forbidden", "Cache-Control: no-store");
    }

    async void Loaded(object sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (closing || loaded) return;
        try
        {
            if (!e.IsSuccess) throw new InvalidOperationException("无法加载离线页面。" + e.WebErrorStatus);
            loaded = Host.PageReady = true;
            web.BringToFront();
            loading.Hide();
            if (!Host.Testing) { timeout.Stop(); web.Focus(); return; }
            var core = web.CoreWebView2;
            if (Host.TestMode == "repeat")
                for (int i = 0; i < 100 && reactivations == 0 && !closing; i++) await Task.Delay(50);
            if (closing) return;
            await CheckPage(core);
            if (closing) return;
            if (Host.TestMode == "page" || Host.TestMode == "shortcut")
            {
                timeout.Interval = 5000;
                if (Host.TestMode == "page") await core.ExecuteScriptAsync("window.close()");
                else
                {
                    await core.CallDevToolsProtocolMethodAsync("Emulation.setFocusEmulationEnabled", "{\"enabled\":true}");
                    await core.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent",
                        "{\"type\":\"rawKeyDown\",\"modifiers\":2,\"key\":\"w\",\"code\":\"KeyW\",\"windowsVirtualKeyCode\":87}");
                }
            }
            else BeginInvoke(new Action(Close));
        }
        catch (Exception ex) { Fail(ex); }
    }

    void SaveExport(object sender, CoreWebView2DownloadStartingEventArgs e)
    {
        var uri = e.DownloadOperation.Uri;
        if (Host.Testing || closing || !(IsBlob(uri) || uri.StartsWith("data:", StringComparison.Ordinal)))
        {
            e.Cancel = true;
            return;
        }
        // Defer the COM event before opening a modal native dialog.
        var deferral = e.GetDeferral();
        e.Handled = true;
        BeginInvoke(new Action(() => {
            try
            {
                using (var dialog = new SaveFileDialog {
                    FileName = Path.GetFileName(e.ResultFilePath), RestoreDirectory = true,
                    Title = "导出文件", OverwritePrompt = true, Filter = "所有文件 (*.*)|*.*" })
                {
                    if (!closing && dialog.ShowDialog(this) == DialogResult.OK) e.ResultFilePath = dialog.FileName;
                    else e.Cancel = true;
                }
            }
            finally { deferral.Complete(); }
        }));
    }

    // No general host object or clipboard reads. The only accepted command writes
    // plain text while a user gesture is active on this foreground document.
    const string Bridge = @"
(() => {
  if (top !== self || location.href.split('#')[0] !== '" + Url + @"') return;
  const host = chrome.webview, pending = new Map();
  addEventListener('keydown', e => {
    if (!e.isTrusted || !e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.code !== 'KeyW') return;
    e.preventDefault();
    window.close();
  }, true);
  let n = 0;
  host.addEventListener('message', e => {
    const [id, state] = String(e.data).split(':');
    const finish = pending.get(id);
    if (finish) finish(state === 'ok');
  });
  async function copyText(value) {
    if (typeof value !== 'string' || !value || value.length > 2097152 || value.includes('\0'))
      throw new TypeError('无法复制这段文本');
    if (!navigator.userActivation.isActive || !document.hasFocus())
      throw new DOMException('需要点击复制', 'NotAllowedError');
    return new Promise((resolve, reject) => {
      const id = String(++n);
      const timer = setTimeout(() => pending.get(id)?.(false), 3000);
      pending.set(id, ok => {
        clearTimeout(timer);
        pending.delete(id);
        if (ok) resolve(); else reject(new Error('剪贴板暂时不可用'));
      });
      host.postMessage('copy:' + id + '\n' + value);
    });
  }
  Object.defineProperty(window, 'naiHost', {value: Object.freeze({copyText})});
})();";

    async void CopyText(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (Host.Testing || closing || !IsPage(e.Source)) return;
        var core = web.CoreWebView2;
        try
        {
            string message = e.TryGetWebMessageAsString();
            if (string.IsNullOrEmpty(message) || !message.StartsWith("copy:", StringComparison.Ordinal)) return;
            int split = message.IndexOf('\n'), id;
            if (split < 6 || split > 15 || !int.TryParse(message.Substring(5, split - 5),
                NumberStyles.None, CultureInfo.InvariantCulture, out id)) return;
            string value = message.Substring(split + 1);
            bool success = false;
            if (value.Length > 0 && value.Length <= 2097152 && value.IndexOf('\0') == -1 &&
                await core.ExecuteScriptAsync("document.hasFocus() && navigator.userActivation.isActive") == "true" &&
                !closing && GetForegroundWindow() == Handle && IsPage(core.Source))
            {
                try { Clipboard.SetText(value, TextDataFormat.UnicodeText); success = true; }
                catch (ExternalException) { }
            }
            if (!closing) core.PostWebMessageAsString(id.ToString(CultureInfo.InvariantCulture) + (success ? ":ok" : ":error"));
        }
        catch (ArgumentException) { }
        catch (InvalidOperationException) { }
        catch (COMException) { }
    }

    const string TestGuard = @"
(() => {
  const errors = window.__hostErrors = [];
  addEventListener('error', e => errors.push(String(e.message)));
  addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  const deny = async () => { throw new DOMException('Self-test mode', 'NotAllowedError'); };
  Object.defineProperty(navigator, 'clipboard', {value: Object.freeze({write:deny,writeText:deny,read:deny,readText:deny})});
  const exec = document.execCommand.bind(document);
  document.execCommand = (name,...args) => /^(copy|cut)$/i.test(name) ? false : exec(name,...args);
})();";

    const string Probe = @"
(() => {
  const key = 'host-test-' + Math.random();
  let storage = false;
  try {
    localStorage.setItem(key, key);
    storage = localStorage.getItem(key) === key;
    localStorage.removeItem(key);
  } catch {}
  const ready = window.__NAI_READY__ === true;
  let status = null, serializable = false;
  try {
    const json = JSON.stringify(window.__NAI_STATUS__);
    if (json !== undefined) { status = JSON.parse(json); serializable = true; }
  } catch (e) { window.__hostErrors.push(String(e)); }
  return {ok:ready && serializable && storage && isSecureContext && !!window.naiHost &&
      window.__hostErrors.length === 0, ready, status, serializable, storage, secure:isSecureContext,
      bridge:!!window.naiHost, errors:window.__hostErrors, viewport:[innerWidth,innerHeight,devicePixelRatio]};
})();";

    async Task CheckPage(CoreWebView2 core)
    {
        var wait = Stopwatch.StartNew();
        do
        {
            await Task.Delay(120);
            if (closing) return;
            if (await core.ExecuteScriptAsync("window.__NAI_READY__ === true && typeof window.__NAI_STATUS__ !== 'undefined'") == "true") break;
        } while (wait.ElapsedMilliseconds < 20000);
        await Task.Delay(450);
        if (closing) return;
        var result = Host.Json.Deserialize<Dictionary<string, object>>(await core.ExecuteScriptAsync(Probe));
        if (result == null) throw new InvalidOperationException("页面状态不可读取。");
        using (var buffer = new MemoryStream())
        {
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, buffer);
            File.WriteAllBytes(Path.Combine(Host.TestDir, "screenshot.png"), buffer.ToArray());
            buffer.Position = 0;
            using (var bitmap = new Bitmap(buffer))
            {
                result["pixels"] = new[] { bitmap.Width, bitmap.Height };
                var colors = new HashSet<int>();
                for (int y = 0; y < bitmap.Height; y += 27)
                    for (int x = 0; x < bitmap.Width; x += 27) colors.Add(bitmap.GetPixel(x, y).ToArgb());
                result["nonblank"] = colors.Count > 1;
                TestPassed = (bool)result["ok"] && colors.Count > 1;
            }
        }
        if (Host.TestMode == "repeat" && reactivations == 0) TestPassed = false;
        result["mode"] = Host.TestMode;
        result["reactivations"] = reactivations;
        result["browserPid"] = core.BrowserProcessId;
        result["ok"] = TestPassed;
        result["screenshot"] = "screenshot.png";
        result["webViewVersion"] = core.Environment.BrowserVersionString;
        Host.WriteReport(result);
    }
}
