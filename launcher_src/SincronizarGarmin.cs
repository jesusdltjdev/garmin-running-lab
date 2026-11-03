using System;
using System.Diagnostics;
using System.IO;

namespace SincronizarGarmin
{
    class Program
    {
        static void Main(string[] args)
        {
            Console.Title = "Cortex Run — Sincronización Garmin Lab";
            try
            {
                Console.OutputEncoding = System.Text.Encoding.UTF8;
            }
            catch { }

            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("==================================================================");
            Console.WriteLine("  🚀 CORTEX RUN — MOTOR DE SINCRONIZACIÓN GARMIN LAB v2.5");
            Console.WriteLine("  Descarga de telemetría 1 Hz, GPS, métricas de salud y biomecánica");
            Console.WriteLine("==================================================================");
            Console.ResetColor();
            Console.WriteLine();

            string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string nodeExe = ResolveNodeExe();

            if (string.IsNullOrEmpty(nodeExe))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró Node.js en el sistema.");
                Console.WriteLine("Por favor instala Node.js desde https://nodejs.org/");
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            string syncScript = Path.Combine(projectDir, "scripts", "sync-incremental.mjs");
            if (!File.Exists(syncScript))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró el script de sincronización en:");
                Console.WriteLine(syncScript);
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("[INFO] Iniciando sincronización incremental con Garmin Connect...");
            Console.ResetColor();
            Console.WriteLine();

            string scriptArgs = "scripts/sync-incremental.mjs";
            if (args != null && args.Length > 0)
            {
                scriptArgs += " " + string.Join(" ", args);
            }

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodeExe;
            psi.Arguments = scriptArgs;
            psi.WorkingDirectory = projectDir;
            psi.UseShellExecute = false;
            psi.RedirectStandardOutput = false;
            psi.RedirectStandardError = false;

            try
            {
                Process proc = Process.Start(psi);
                proc.WaitForExit();

                Console.WriteLine();
                if (proc.ExitCode == 0)
                {
                    Console.ForegroundColor = ConsoleColor.Green;
                    Console.WriteLine("==================================================================");
                    Console.WriteLine("  ✓ ¡SINCRONIZACIÓN COMPLETADA CON ÉXITO!");
                    Console.WriteLine("  La base de datos local y series temporales han sido actualizadas.");
                    Console.WriteLine("==================================================================");
                    Console.ResetColor();
                }
                else
                {
                    Console.ForegroundColor = ConsoleColor.Yellow;
                    Console.WriteLine("==================================================================");
                    Console.WriteLine("  ⚠ El proceso de sincronización finalizó con código: " + proc.ExitCode);
                    Console.WriteLine("==================================================================");
                    Console.ResetColor();
                }
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("\n[ERROR CRÍTICO] " + ex.Message);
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
