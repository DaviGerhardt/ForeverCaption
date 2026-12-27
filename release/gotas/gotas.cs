// ForeverCaption - by revmpt
// Conta-gotas: congela a tela inteira (todos os monitores), mostra uma lupa redonda e escreve a cor clicada (#rrggbb). Esc ou botao direito desiste.
// Como a tela fica coberta pela propria foto, o clique nunca chega no Premiere. So abre quando a pessoa clica no conta-gotas e fecha sozinho.
// Montar: mcs -target:winexe -optimize+ -r:System.Drawing.dll -r:System.Windows.Forms.dll -out:extension/lib/conta-gotas.exe release/gotas/gotas.cs
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Reflection; using System.Runtime.InteropServices; using System.Windows.Forms;
[assembly: AssemblyTitle("ForeverCaption conta-gotas")] [assembly: AssemblyCompany("revmpt")] [assembly: AssemblyProduct("ForeverCaption")] [assembly: AssemblyVersion("1.0.0.0")]
class Gotas : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  const int N = 13; // lupa redonda: 13 pontos de lado a lado, em volta do ponteiro
  readonly Bitmap shot; readonly Timer clock = new Timer(); readonly DateTime born = DateTime.Now; float k = 1, grow = 0; Point at; string got = "";
  Gotas(Rectangle all) {
    shot = new Bitmap(all.Width, all.Height, PixelFormat.Format32bppPArgb); using (var g = Graphics.FromImage(shot)) g.CopyFromScreen(all.Location, Point.Empty, all.Size);
    AutoScaleMode = AutoScaleMode.None; FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.Manual; Bounds = all; ShowInTaskbar = false; TopMost = true; KeyPreview = true; Text = "Conta-gotas";
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Opaque, true); var p = Cursor.Position; at = new Point(p.X - all.X, p.Y - all.Y);
    using (var g = CreateGraphics()) k = Math.Max(1, g.DpiX / 96f); clock.Interval = 15; clock.Tick += (o, e) => { double t = Math.Min(1, (DateTime.Now - born).TotalSeconds / 0.16); grow = (float)(1 - Math.Pow(1 - t, 3)); if (t >= 1) clock.Stop(); Invalidate(Area(at)); }; clock.Start();
  }
  Color Here(Point p) { return shot.GetPixel(Math.Max(0, Math.Min(shot.Width - 1, p.X)), Math.Max(0, Math.Min(shot.Height - 1, p.Y))); }
  static string Hex(Color c) { return "#" + c.R.ToString("x2") + c.G.ToString("x2") + c.B.ToString("x2"); }
  float R { get { return 46 * k; } } // raio
  Rectangle Screen0(Point p) { var s = Screen.FromPoint(new Point(p.X + Left, p.Y + Top)).Bounds; s.Offset(-Left, -Top); return s; }
  Rectangle Area(Point p) { int d = (int)(R + 44 * k); return new Rectangle(p.X - d * 2, p.Y - d, d * 4, d * 2); }
  static GraphicsPath Round(RectangleF r) { var g = new GraphicsPath(); float d = r.Height; g.AddArc(r.X, r.Y, d, d, 90, 180); g.AddArc(r.Right - d, r.Y, d, d, 270, 180); g.CloseFigure(); return g; }
  protected override void OnShown(EventArgs e) { base.OnShown(e); Cursor.Hide(); Activate(); try { SetForegroundWindow(Handle); } catch (Exception) { } }
  protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); Close(); }
  protected override void OnMouseMove(MouseEventArgs e) { if (e.Location == at) return; Invalidate(Area(at)); at = e.Location; Invalidate(Area(at)); }
  protected override void OnMouseUp(MouseEventArgs e) { if (e.Button == MouseButtons.Left) got = Hex(Here(e.Location)); Close(); } // no soltar: assim nem o soltar do botao chega no Premiere
  protected override void OnKeyDown(KeyEventArgs e) {
    if (e.KeyCode == Keys.Escape) { Close(); return; } if (e.KeyCode == Keys.Enter) { got = Hex(Here(at)); Close(); return; }
    int x = e.KeyCode == Keys.Left ? -1 : e.KeyCode == Keys.Right ? 1 : 0, y = e.KeyCode == Keys.Up ? -1 : e.KeyCode == Keys.Down ? 1 : 0; if (x != 0 || y != 0) Cursor.Position = new Point(Cursor.Position.X + x, Cursor.Position.Y + y); // seta = um ponto, para acertar um detalhe
  }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.CompositingMode = CompositingMode.SourceCopy; g.DrawImage(shot, e.ClipRectangle, e.ClipRectangle, GraphicsUnit.Pixel); g.CompositingMode = CompositingMode.SourceOver;
    if (grow <= 0) return; g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
    var now = Here(at); float cx = at.X + .5f, cy = at.Y + .5f, r = R * (.7f + .3f * grow), z = 2 * r / N; int a = (int)(255 * grow);
    for (int i = 6; i > 0; i--) using (var b = new SolidBrush(Color.FromArgb((int)(9 * grow), 0, 0, 0))) Disc(g, b, cx, cy + 2 * k, r + (3 + i) * k); // sombra leve
    using (var b = new SolidBrush(Color.FromArgb(a, 255, 255, 255))) Disc(g, b, cx, cy, r + 4 * k); using (var b = new SolidBrush(Color.FromArgb(a, now))) Disc(g, b, cx, cy, r + 3 * k); // anel na cor de agora, com um fio branco
    int side = (int)Math.Ceiling(2 * r) + 2; using (var big = new Bitmap(side, side, PixelFormat.Format32bppPArgb)) {
      using (var q = Graphics.FromImage(big)) for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int x = at.X + i - N / 2, y = at.Y + j - N / 2; int x0 = (int)Math.Round(i * z), y0 = (int)Math.Round(j * z), x1 = (int)Math.Round((i + 1) * z) + (i == N - 1 ? 2 : 0), y1 = (int)Math.Round((j + 1) * z) + (j == N - 1 ? 2 : 0); using (var b = new SolidBrush(x < 0 || y < 0 || x >= shot.Width || y >= shot.Height ? Color.FromArgb(15, 17, 21) : Here(new Point(x, y)))) q.FillRectangle(b, x0, y0, x1 - x0, y1 - y0); }
      using (var t = new TextureBrush(big)) { t.TranslateTransform(cx - r, cy - r); Disc(g, t, cx, cy, r); } }
    bool light = now.R * .299 + now.G * .587 + now.B * .114 > 140; using (var p = new Pen(Color.FromArgb(a, light ? Color.FromArgb(20, 22, 28) : Color.White), 1.5f * k)) g.DrawRectangle(p, cx - z / 2, cy - z / 2, z, z); // o ponto escolhido
    float w = 62 * k, h = 22 * k; var s = Screen0(at); float px = Math.Max(s.Left + 4, Math.Min(s.Right - w - 4, cx - w / 2)), py = cy + r + 10 * k; if (py + h + 4 > s.Bottom) py = cy - r - 10 * k - h; var box = new RectangleF(px, py, w, h);
    using (var path = Round(box)) using (var b = new SolidBrush(Color.FromArgb((int)(235 * grow), 19, 21, 27))) g.FillPath(b, path);
    g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit; using (var f = new Font("Segoe UI", 12 * k, FontStyle.Bold, GraphicsUnit.Pixel)) using (var b = new SolidBrush(Color.FromArgb(a, 231, 233, 237))) using (var m = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center, FormatFlags = StringFormatFlags.NoWrap }) g.DrawString(Hex(now).Substring(1).ToUpper(), f, b, box, m);
  }
  static void Disc(Graphics g, Brush b, float x, float y, float r) { g.FillEllipse(b, x - r, y - r, 2 * r, 2 * r); }
  [STAThread] static int Main(string[] a) {
    try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch (Exception) { try { SetProcessDPIAware(); } catch (Exception) { } } // Windows antigo
    try { var f = new Gotas(SystemInformation.VirtualScreen); Application.Run(f); Console.Out.Write(f.got); Console.Out.Flush(); return 0; } catch (Exception e) { Console.Error.Write(e.Message); return 1; }
  }
}
