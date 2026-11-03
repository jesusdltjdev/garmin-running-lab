using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

namespace GarminRunningLab
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            try
            {
                string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');

                string nodeExe = ResolveNodeExe();
                if (string.IsNullOrEmpty(nodeExe))
                {
                    MessageBox.Show(
                        "No se encontró Node.js instalado en el sistema.\n\nPor favor instala Node.js (v18 o superior) desde https://nodejs.org/ para ejecutar Garmin Running Lab.",
                        "Garmin Running Lab — Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                string serverScript = Path.Combine(projectDir, "server.mjs");
                if (!File.Exists(serverScript))
                {
                    MessageBox.Show(
                        "No se encontró el archivo del servidor:\n" + serverScript + "\n\nAsegúrate de ejecutar este archivo desde la carpeta raíz del proyecto.",
                        "Garmin Running Lab — Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                // 1. Comprobar si el servidor ya está activo y respondiendo
                bool isRunning = CheckServerOnline("http://127.0.0.1:3333/api/summary", 500);

                if (!isRunning)
                {
                    // 2. Iniciar server.mjs de forma silenciosa e independiente
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = nodeExe;
                    psi.Arguments = "server.mjs";
                    psi.WorkingDirectory = projectDir;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;

                    Process p = Process.Start(psi);

                    // 3. Esperar hasta que el servidor HTTP responda (máximo 6 segundos)
                    int retries = 0;
                    while (!isRunning && retries < 25)
                    {
                        Thread.Sleep(200);
                        isRunning = CheckServerOnline("http://127.0.0.1:3333/api/summary", 300);
                        retries++;
                    }
                }

                // 4. Abrir el navegador en el laboratorio
                OpenBrowser("http://localhost:3333");
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Ocurrió un error al iniciar Garmin Running Lab:\n\n" + ex.Message,
                    "Garmin Running Lab — Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        static void OpenBrowser(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = url,
                    UseShellExecute = true
                });
            }
            catch
            {
                try
                {
                    Process.Start("cmd.exe", "/c start " + url);
                }
                catch { }
            }
        }

        static bool CheckServerOnline(string url, int timeoutMs)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.Method = "GET";
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    return (res.StatusCode == HttpStatusCode.OK);
                }
            }
            catch
            {
                return false;
            }
        }

        static string ResolveNodeExe()
        {
            // 1. PATH del sistema
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] paths = pathEnv.Split(';');
            foreach (string p in paths)
            {
                try
                {
                    string candidate = Path.Combine(p.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }

            // 2. Rutas estándar en Windows
            string[] standardLocations = new string[]
            {
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"npm\node.exe")
            };

            foreach (string loc in standardLocations)
            {
                if (File.Exists(loc)) return loc;
            }

            return null;
        }
    }
}
