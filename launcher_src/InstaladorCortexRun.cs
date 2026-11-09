using System;
using System.Diagnostics;
using System.IO;

namespace InstaladorCortexRun
{
    class Program
    {
        static void Main(string[] args)
        {
            Console.Title = "Cortex Run — Asistente de Instalación y Bienvenida";
            try
            {
                Console.OutputEncoding = System.Text.Encoding.UTF8;
            }
            catch { }

            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("==================================================================");
            Console.WriteLine("  🏃 CORTEX RUN v2.0 — ASISTENTE DE INSTALACIÓN Y BIENVENIDA");
            Console.WriteLine("==================================================================");
            Console.ResetColor();
            Console.WriteLine();

            string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string wizardScript = Path.Combine(projectDir, "scripts", "onboarding_wizard.py");

            if (!File.Exists(wizardScript))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró el script de instalación en:");
                Console.WriteLine(wizardScript);
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            string pythonExe = ResolvePythonExe();
            if (string.IsNullOrEmpty(pythonExe))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] No se encontró Python 3 instalado en este equipo.");
                Console.ResetColor();
                Console.WriteLine();
                Console.WriteLine("Cortex Run requiere Python (versión 3.10 o superior) para comunicarse");
                Console.WriteLine("con los servidores seguros de Garmin Connect.");
                Console.WriteLine();
                Console.ForegroundColor = ConsoleColor.Yellow;
                Console.WriteLine("Por favor, descarga e instala Python gratis desde:");
                Console.WriteLine("👉 https://www.python.org/downloads/");
                Console.WriteLine();
                Console.WriteLine("IMPORTANTE: Durante la instalación, marca la casilla:");
                Console.WriteLine("☑ 'Add python.exe to PATH'");
                Console.ResetColor();
                WaitAndExit(1);
                return;
            }

            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("[INFO] Entorno local verificado. Iniciando asistente interactivo...");
            Console.ResetColor();
            Console.WriteLine();

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = pythonExe;
            psi.Arguments = "\"" + wizardScript + "\"";
            psi.WorkingDirectory = projectDir;
            psi.UseShellExecute = false;

            try
            {
                Process proc = Process.Start(psi);
                proc.WaitForExit();
                Environment.Exit(proc.ExitCode);
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("[ERROR] Error al ejecutar el asistente: " + ex.Message);
                Console.ResetColor();
                WaitAndExit(1);
            }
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

        static string ResolvePythonExe()
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] paths = pathEnv.Split(';');
            foreach (string p in paths)
            {
                try
                {
                    string candidate = Path.Combine(p.Trim(), "python.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }

            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new string[]
            {
                @"C:\Python314\python.exe",
                @"C:\Python313\python.exe",
                @"C:\Python312\python.exe",
                @"C:\Python311\python.exe",
                @"C:\Python310\python.exe",
                Path.Combine(localAppData, @"Programs\Python\Python314\python.exe"),
                Path.Combine(localAppData, @"Programs\Python\Python313\python.exe"),
                Path.Combine(localAppData, @"Programs\Python\Python312\python.exe"),
                Path.Combine(localAppData, @"Programs\Python\Python311\python.exe"),
                Path.Combine(localAppData, @"Programs\Python\Python310\python.exe")
            };

            foreach (string c in candidates)
            {
                if (File.Exists(c)) return c;
            }

            return null;
        }
    }
}
