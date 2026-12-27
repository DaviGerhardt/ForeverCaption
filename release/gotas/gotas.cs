// ForeverCaption - by revmpt
// Conta-gotas: congela a tela inteira (todos os monitores), mostra uma lupa e escreve a cor clicada (#rrggbb). Esc ou botao direito desiste.
// Como a tela fica coberta pela propria foto, o clique nunca chega no Premiere. So abre quando a pessoa clica no conta-gotas e fecha sozinho.
// Montar: mcs -target:winexe -optimize+ -r:System.Drawing.dll -r:System.Windows.Forms.dll -out:extension/lib/conta-gotas.exe release/gotas/gotas.cs
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Reflection; using System.Runtime.InteropServices; using System.Windows.Forms;
[assembly: AssemblyTitle("ForeverCaption conta-gotas")] [assembly: AssemblyCompany("revmpt")] [assembly: AssemblyProduct("ForeverCaption")] [assembly: AssemblyVersion("1.0.0.0")]
class Gotas : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  const int N = 11, Z = 12, BOX = N * Z, PILL = 30, GAP = 22; // lupa: 11 x 11 pontos, 12 vezes maiores
  readonly Bitmap shot; readonly Font font = new Font("Segoe UI", 15, FontStyle.Bold, GraphicsUnit.Pixel); Point at; string got = "";
  Gotas(Rectangle all) {
    shot = new Bitmap(all.Width, all.Height, PixelFormat.Format32bppPArgb); using (var g = Graphics.FromImage(shot)) g.CopyFromScreen(all.Location, Point.Empty, all.Size);
    AutoScaleMode = AutoScaleMode.None; FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.Manual; Bounds = all; ShowInTaskbar = false; TopMost = true; KeyPreview = true; Cursor = Cursors.Cross; Text = "Conta-gotas";
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Opaque, true); var p = Cursor.Position; at = new Point(p.X - all.X, p.Y - all.Y);
  }
  Color Here(Point p) { return shot.GetPixel(Math.Max(0, Math.Min(shot.Width - 1, p.X)), Math.Max(0, Math.Min(shot.Height - 1, p.Y))); }
  static string Hex(Color c) { return "#" + c.R.ToString("x2") + c.G.ToString("x2") + c.B.ToString("x2"); }
  Rectangle Lens(Point p) { // ao lado do cursor, sempre dentro do monitor em que ele esta
    var s = Screen.FromPoint(new Point(p.X + Left, p.Y + Top)).Bounds; s.Offset(-Left, -Top); int w = BOX + 4, h = BOX + PILL + 4, x = p.X + GAP, y = p.Y + GAP; if (x + w > s.Right) x = p.X - GAP - w; if (y + h > s.Bottom) y = p.Y - GAP - h; return new Rectangle(x, y, w, h);
  }
  protected override void OnShown(EventArgs e) { base.OnShown(e); Activate(); try { SetForegroundWindow(Handle); } catch (Exception) { } }
  protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); Close(); }
  protected override void OnMouseMove(MouseEventArgs e) { if (e.Location == at) return; var a = Lens(at); at = e.Location; a.Inflate(2, 2); Invalidate(a); a = Lens(at); a.Inflate(2, 2); Invalidate(a); }
  protected override void OnMouseUp(MouseEventArgs e) { if (e.Button == MouseButtons.Left) got = Hex(Here(e.Location)); Close(); } // no soltar: assim nem o soltar do botao chega no Premiere
  protected override void OnKeyDown(KeyEventArgs e) {
    if (e.KeyCode == Keys.Escape) { Close(); return; } if (e.KeyCode == Keys.Enter) { got = Hex(Here(at)); Close(); return; }
    int x = e.KeyCode == Keys.Left ? -1 : e.KeyCode == Keys.Right ? 1 : 0, y = e.KeyCode == Keys.Up ? -1 : e.KeyCode == Keys.Down ? 1 : 0; if (x != 0 || y != 0) Cursor.Position = new Point(Cursor.Position.X + x, Cursor.Position.Y + y); // seta = um ponto, para acertar um detalhe
  }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.CompositingMode = CompositingMode.SourceCopy; g.DrawImage(shot, e.ClipRectangle, e.ClipRectangle, GraphicsUnit.Pixel); g.CompositingMode = CompositingMode.SourceOver;
    var r = Lens(at); if (!r.IntersectsWith(e.ClipRectangle)) return; using (var b = new SolidBrush(Color.FromArgb(19, 21, 27))) g.FillRectangle(b, r);
    for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int x = at.X + i - N / 2, y = at.Y + j - N / 2; using (var b = new SolidBrush(x < 0 || y < 0 || x >= shot.Width || y >= shot.Height ? Color.Black : Here(new Point(x, y)))) g.FillRectangle(b, r.X + 2 + i * Z, r.Y + 2 + j * Z, Z, Z); }
    int c = N / 2 * Z; using (var k = new Pen(Color.Black, 1)) g.DrawRectangle(k, r.X + c, r.Y + c, Z + 3, Z + 3); using (var w = new Pen(Color.White, 2)) g.DrawRectangle(w, r.X + 2 + c, r.Y + 2 + c, Z, Z);
    var now = Here(at); using (var b = new SolidBrush(now)) g.FillRectangle(b, r.X + 9, r.Y + BOX + 10, 16, 16); g.DrawRectangle(Pens.Gray, r.X + 9, r.Y + BOX + 10, 16, 16);
    TextRenderer.DrawText(g, Hex(now).ToUpper(), font, new Rectangle(r.X + 30, r.Y + BOX + 2, BOX - 28, PILL), Color.White, TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.NoPadding); using (var p = new Pen(Color.FromArgb(125, 155, 255), 2)) g.DrawRectangle(p, r.X + 1, r.Y + 1, r.Width - 2, r.Height - 2);
  }
  [STAThread] static int Main(string[] a) {
    try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch (Exception) { try { SetProcessDPIAware(); } catch (Exception) { } } // Windows antigo
    try { var f = new Gotas(SystemInformation.VirtualScreen); Application.Run(f); Console.Out.Write(f.got); Console.Out.Flush(); return 0; } catch (Exception e) { Console.Error.Write(e.Message); return 1; }
  }
}
