using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

namespace CortexRunBetaSetup
{
    public class SetupForm : Form
    {
        private TextBox txtInstallDir;
        private CheckBox chkDesktopShortcut;
        private CheckBox chkLaunchNow;
        private ProgressBar progressBar;
        private Label lblStatus;
        private Button btnInstall;
        private Button btnBrowse;

        public SetupForm()
        {
            this.Text = "Instalador Cortex Endurance Beta v3.0 — Garmin Multi-Sport Lab";
            this.Size = new Size(580, 410);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(13, 17, 23);
            this.ForeColor = Color.FromArgb(240, 246, 252);
            this.Font = new Font("Segoe UI", 9.5F, FontStyle.Regular);

            try
            {
                this.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch { }

            Label lblTitle = new Label();
            lblTitle.Text = "Cortex Endurance · Beta Installer";
            lblTitle.Font = new Font("Segoe UI", 16F, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(56, 189, 248);
            lblTitle.Location = new Point(28, 22);
            lblTitle.AutoSize = true;
            this.Controls.Add(lblTitle);

            Label lblSubtitle = new Label();
            lblSubtitle.Text = "Observatorio Local-First de Carrera, Ciclismo, Natación, Sueño y VFC.\nAl abrir la app podrás pegar tu Garmin Personal API Key de forma segura (AES-256).";
            lblSubtitle.Font = new Font("Segoe UI", 9.2F, FontStyle.Regular);
            lblSubtitle.ForeColor = Color.FromArgb(160, 174, 192);
            lblSubtitle.Location = new Point(30, 58);
            lblSubtitle.Size = new Size(510, 44);
            this.Controls.Add(lblSubtitle);

            Label lblDir = new Label();
            lblDir.Text = "Carpeta de instalación:";
            lblDir.Font = new Font("Segoe UI", 9.5F, FontStyle.Bold);
            lblDir.Location = new Point(30, 115);
            lblDir.AutoSize = true;
            this.Controls.Add(lblDir);

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "CortexRun"
            );

            txtInstallDir = new TextBox();
            txtInstallDir.Text = defaultDir;
            txtInstallDir.Location = new Point(30, 140);
            txtInstallDir.Size = new Size(410, 26);
            txtInstallDir.BackColor = Color.FromArgb(22, 27, 34);
            txtInstallDir.ForeColor = Color.White;
            txtInstallDir.BorderStyle = BorderStyle.FixedSingle;
            this.Controls.Add(txtInstallDir);

            btnBrowse = new Button();
            btnBrowse.Text = "Cambiar...";
            btnBrowse.Location = new Point(450, 138);
            btnBrowse.Size = new Size(90, 28);
            btnBrowse.FlatStyle = FlatStyle.Flat;
            btnBrowse.BackColor = Color.FromArgb(33, 38, 45);
            btnBrowse.ForeColor = Color.White;
            btnBrowse.Click += OnBrowseClick;
            this.Controls.Add(btnBrowse);

            chkDesktopShortcut = new CheckBox();
            chkDesktopShortcut.Text = "Crear acceso directo en el Escritorio (Cortex Run)";
            chkDesktopShortcut.Checked = true;
            chkDesktopShortcut.Location = new Point(30, 182);
            chkDesktopShortcut.Size = new Size(480, 24);
            this.Controls.Add(chkDesktopShortcut);

            chkLaunchNow = new CheckBox();
            chkLaunchNow.Text = "Iniciar Cortex Run al terminar y abrir configuración de API Key";
            chkLaunchNow.Checked = true;
            chkLaunchNow.Location = new Point(30, 212);
            chkLaunchNow.Size = new Size(480, 24);
            this.Controls.Add(chkLaunchNow);

            lblStatus = new Label();
            lblStatus.Text = "Listo para instalar en tu equipo (100% privado y local).";
            lblStatus.ForeColor = Color.FromArgb(139, 148, 158);
            lblStatus.Location = new Point(30, 252);
            lblStatus.Size = new Size(510, 22);
            this.Controls.Add(lblStatus);

            progressBar = new ProgressBar();
            progressBar.Location = new Point(30, 278);
            progressBar.Size = new Size(510, 18);
            progressBar.Minimum = 0;
            progressBar.Maximum = 100;
            progressBar.Value = 0;
            this.Controls.Add(progressBar);

            btnInstall = new Button();
            btnInstall.Text = "Instalar Cortex Run Beta";
            btnInstall.Font = new Font("Segoe UI", 10.5F, FontStyle.Bold);
            btnInstall.Location = new Point(30, 314);
            btnInstall.Size = new Size(510, 42);
            btnInstall.FlatStyle = FlatStyle.Flat;
            btnInstall.BackColor = Color.FromArgb(16, 185, 129);
            btnInstall.ForeColor = Color.FromArgb(10, 15, 20);
            btnInstall.Cursor = Cursors.Hand;
            btnInstall.Click += OnInstallClick;
            this.Controls.Add(btnInstall);
        }

        private void OnBrowseClick(object sender, EventArgs e)
        {
            using (FolderBrowserDialog fbd = new FolderBrowserDialog())
            {
                fbd.SelectedPath = txtInstallDir.Text;
                fbd.Description = "Selecciona la carpeta donde se instalará Cortex Run Beta:";
                if (fbd.ShowDialog() == DialogResult.OK)
                {
                    txtInstallDir.Text = fbd.SelectedPath;
                }
            }
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            string targetDir = txtInstallDir.Text.Trim();
            if (string.IsNullOrEmpty(targetDir))
            {
                MessageBox.Show("Selecciona una carpeta de instalación válida.", "Cortex Run", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            btnInstall.Enabled = false;
            btnBrowse.Enabled = false;
            txtInstallDir.Enabled = false;

            try
            {
                lblStatus.Text = "Extrayendo archivos de Cortex Run Beta...";
                progressBar.Value = 25;
                Application.DoEvents();

                Program.ExtractEmbeddedPayload(targetDir);

                progressBar.Value = 75;
                if (chkDesktopShortcut.Checked)
                {
                    lblStatus.Text = "Creando acceso directo en el Escritorio...";
                    Application.DoEvents();
                    Program.CreateDesktopShortcut(targetDir);
                }

                progressBar.Value = 100;
                lblStatus.ForeColor = Color.FromArgb(52, 211, 153);
                lblStatus.Text = "¡Instalación completada con éxito!";
                Application.DoEvents();

                if (chkLaunchNow.Checked)
                {
                    Program.LaunchInstalledApp(targetDir);
                }

                MessageBox.Show(
                    "Cortex Run Beta se ha instalado correctamente en:\n" + targetDir +
                    "\n\nSe abrirá tu navegador web en http://localhost:3333 para que introduzcas tu Garmin Personal API Key de forma segura.",
                    "Instalación Completada — Cortex Run Beta",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
                this.Close();
            }
            catch (Exception ex)
            {
                btnInstall.Enabled = true;
                btnBrowse.Enabled = true;
                txtInstallDir.Enabled = true;
                lblStatus.ForeColor = Color.FromArgb(248, 113, 113);
                lblStatus.Text = "Error: " + ex.Message;
                MessageBox.Show("Error durante la instalación:\n" + ex.Message, "Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            // Modo CLI para pruebas automatizadas o instalación silenciosa:
            // Cortex-Run-Beta-Setup.exe --extract-only "<targetDir>"
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--extract-only" && i + 1 < args.Length)
                {
                    try
                    {
                        ExtractEmbeddedPayload(args[i + 1]);
                        return 0;
                    }
                    catch (Exception ex)
                    {
                        Console.Error.WriteLine("[SETUP ERROR] " + ex.Message);
                        return 1;
                    }
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
            return 0;
        }

        public static void ExtractEmbeddedPayload(string targetDir)
        {
            Directory.CreateDirectory(targetDir);
            Assembly asm = Assembly.GetExecutingAssembly();
            Stream resStream = asm.GetManifestResourceStream("CortexRunPayload.zip");
            if (resStream == null)
            {
                throw new InvalidOperationException("No se encontró el paquete integrado CortexRunPayload.zip en el ejecutable.");
            }

            using (resStream)
            using (ZipArchive archive = new ZipArchive(resStream, ZipArchiveMode.Read))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string fullPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
                    if (!fullPath.StartsWith(Path.GetFullPath(targetDir), StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(fullPath);
                        continue;
                    }

                    // Preservar datos o tokens existentes si el usuario está actualizando una instalación previa
                    bool isUserData = entry.FullName.StartsWith("data/", StringComparison.OrdinalIgnoreCase) ||
                                      entry.FullName.StartsWith("data\\", StringComparison.OrdinalIgnoreCase) ||
                                      entry.FullName.StartsWith(".garmin_tokens/", StringComparison.OrdinalIgnoreCase) ||
                                      entry.FullName.StartsWith(".garmin_tokens\\", StringComparison.OrdinalIgnoreCase);

                    if (isUserData && File.Exists(fullPath))
                    {
                        continue;
                    }

                    Directory.CreateDirectory(Path.GetDirectoryName(fullPath));
                    entry.ExtractToFile(fullPath, true);
                }
            }
        }

        public static void CreateDesktopShortcut(string targetDir)
        {
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string shortcutPath = Path.Combine(desktop, "Cortex Run.lnk");
                string exePath = Path.Combine(targetDir, "Garmin Running Lab.exe");
                string iconPath = Path.Combine(targetDir, "garmin.ico");

                string vbsPath = Path.Combine(Path.GetTempPath(), "create_cortex_shortcut.vbs");
                string vbs =
                    "Set oWS = WScript.CreateObject(\"WScript.Shell\")\r\n" +
                    "Set oLink = oWS.CreateShortcut(\"" + shortcutPath + "\")\r\n" +
                    "oLink.TargetPath = \"" + exePath + "\"\r\n" +
                    "oLink.WorkingDirectory = \"" + targetDir + "\"\r\n" +
                    "oLink.Description = \"Cortex Run — Garmin Multi-Sport Lab\"\r\n" +
                    "oLink.IconLocation = \"" + iconPath + "\"\r\n" +
                    "oLink.Save\r\n";
                File.WriteAllText(vbsPath, vbs);
                ProcessStartInfo psi = new ProcessStartInfo("wscript.exe", "//B //NoLogo \"" + vbsPath + "\"");
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                Process p = Process.Start(psi);
                p.WaitForExit(3000);
                try { File.Delete(vbsPath); } catch { }
            }
            catch { }
        }

        public static void LaunchInstalledApp(string targetDir)
        {
            try
            {
                string launcherExe = Path.Combine(targetDir, "Garmin Running Lab.exe");
                if (File.Exists(launcherExe))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(launcherExe);
                    psi.WorkingDirectory = targetDir;
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                }
            }
            catch { }
        }
    }
}
