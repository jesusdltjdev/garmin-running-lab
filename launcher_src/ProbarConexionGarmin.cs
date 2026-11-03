using System;
using System.Diagnostics;
using System.IO;

namespace ProbarConexionGarmin
{
    class Program
    {
        static void Main(string[] args)
        {
            Console.Title = "Cortex Run — Verificación de Sesión Garmin";
            try
            {
                Console.OutputEncoding = System.Text.Encoding.UTF8;
            }
            catch { }

            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("==================================================================");
            Console.WriteLine("  🔐 CORTEX RUN — VERIFICACIÓN DE SESIÓN Y LOGIN GARMIN");
            Console.WriteLine("==================================================================");
            Console.ResetColor();
            Console.WriteLine();

            string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string nodeExe = ResolveNodeExe();

            if (string.IsNullOrEmpty(nodeExe))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró Node.js en el sistema.");
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            string loginScript = Path.Combine(projectDir, "garmin-login.mjs");
            if (!File.Exists(loginScript))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró garmin-login.mjs en:");
                Console.WriteLine(loginScript);
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("[INFO] Conectando con Garmin Connect para validar tokens y perfil...");
            Console.ResetColor();
            Console.WriteLine();

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodeExe;
            psi.Arguments = "garmin-login.mjs";
            psi.WorkingDirectory = projectDir;
            psi.UseShellExecute = false;

            try
            {
                Process proc = Process.Start(psi);
                proc.WaitForExit();

                Console.WriteLine();
                if (proc.ExitCode == 0)
                {
                    Console.ForegroundColor = ConsoleColor.Green;
                    Console.WriteLine("==================================================================");
                    Console.WriteLine("  ✓ SESIÓN DE GARMIN CONNECT ACTIVA Y VALIDADA.");
                    Console.WriteLine("==================================================================");
                    Console.ResetColor();
                }
                else
                {
                    Console.ForegroundColor = ConsoleColor.Yellow;
                    Console.WriteLine("==================================================================");
                    Console.WriteLine("  ⚠ La autenticación finalizó con código: " + proc.ExitCode);
                    Console.WriteLine("==================================================================");
                    Console.ResetColor();
                }
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] " + ex.Message);
                Console.ResetColor();
            }

            WaitAndExit(0);
        }

        static void WaitAndExit(int code)
        {
            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.DarkGray;
            Console.WriteLine("Presione cualquier tecla para cerrar esta ventana...");
            Console.ResetColor();
            try
            {
                Console.ReadKey(true);
            }
            catch { }
            Environment.Exit(code);
        }

        static string ResolveNodeExe()
        {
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
