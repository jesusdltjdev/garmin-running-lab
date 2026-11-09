using System;
using System.Diagnostics;
using System.IO;

namespace CambiarDePC
{
    class Program
    {
        static void Main(string[] args)
        {
            Console.Title = "Cortex Run — Sincronizador Multi-PC (Git + Entorno)";
            try
            {
                Console.OutputEncoding = System.Text.Encoding.UTF8;
            }
            catch { }

            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("==================================================================");
            Console.WriteLine("  💻 CORTEX RUN — PUENTE MULTI-PC (SINCRONIZACIÓN ENTRE EQUIPOS)");
            Console.WriteLine("  Verifica dependencias locales, actualiza desde GitHub y guarda");
            Console.WriteLine("  automáticamente las nuevas carreras y datos diarios.");
            Console.WriteLine("==================================================================");
            Console.ResetColor();
            Console.WriteLine();

            string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');

            // 1. Verificar Node y dependencias locales (node_modules)
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("[1/4] Verificando entorno Node.js y librerías locales en este PC...");
            Console.ResetColor();

            string nodeModulesDir = Path.Combine(projectDir, "node_modules");
            if (!Directory.Exists(nodeModulesDir))
            {
                Console.WriteLine("      -> node_modules no encontrado en este PC. Instalando paquetes (npm install)...");
                RunCmd(projectDir, "npm.cmd install");
            }
            else
            {
                Console.ForegroundColor = ConsoleColor.Green;
                Console.WriteLine("      ✓ Dependencias de Node listas en este equipo.");
                Console.ResetColor();
            }

            // 2. Traer cambios del otro ordenador (git pull --rebase --autostash)
            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("[2/4] Descargando últimos cambios desde GitHub (git pull)...");
            Console.ResetColor();
            RunCmd(projectDir, "git pull --rebase --autostash origin main");

            // 3. Comprobar si hay datos o mejoras locales para subir al otro PC
            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("[3/4] Guardando y subiendo carreras/datos nuevos a GitHub...");
            Console.ResetColor();

            string statusOutput = RunCmdCapture(projectDir, "git status --porcelain");
            if (!string.IsNullOrWhiteSpace(statusOutput))
            {
                string timestamp = DateTime.Now.ToString("yyyy-MM-dd HH:mm");
                string pcName = Environment.MachineName;
                RunCmd(projectDir, "git add -A");
                RunCmd(projectDir, "git commit -m \"sync(multi-pc): actualizacion de datos y estado desde " + pcName + " (" + timestamp + ")\"");
                int pushCode = RunCmd(projectDir, "git push origin main");
                if (pushCode == 0)
                {
                    Console.ForegroundColor = ConsoleColor.Green;
                    Console.WriteLine("      ✓ Cambios locales subidos a GitHub para el otro ordenador.");
                    Console.ResetColor();
                }
            }
            else
            {
                Console.ForegroundColor = ConsoleColor.Green;
                Console.WriteLine("      ✓ No había cambios locales pendientes de subir. Todo al día.");
                Console.ResetColor();
            }

            // 4. Comprobar credenciales de Garmin en este PC
            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("[4/4] Verificando credenciales de Garmin Connect en este usuario...");
            Console.ResetColor();

            string userHome = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string garminTokenDir = Path.Combine(userHome, ".garminconnect");
            string mcpTokenDir = Path.Combine(userHome, ".garmin_mcp_tokens");
            string projectTokenDir = Path.Combine(projectDir, ".garmin_tokens");

            string projectTokenFile = Path.Combine(projectTokenDir, "garmin_tokens.json");
            string userTokenFile = Path.Combine(garminTokenDir, "garmin_tokens.json");
            string mcpTokenFile = Path.Combine(mcpTokenDir, "garmin_tokens.json");

            bool hasTokens = false;

            // Si los tokens existen en la carpeta compartida en la nube (.garmin_tokens), copiarlos al perfil local
            if (File.Exists(projectTokenFile))
            {
                try
                {
                    if (!Directory.Exists(garminTokenDir)) Directory.CreateDirectory(garminTokenDir);
                    if (!Directory.Exists(mcpTokenDir)) Directory.CreateDirectory(mcpTokenDir);

                    DateTime pTime = File.GetLastWriteTime(projectTokenFile);

                    if (!File.Exists(userTokenFile) || File.GetLastWriteTime(userTokenFile) < pTime)
                    {
                        File.Copy(projectTokenFile, userTokenFile, true);
                    }
                    if (!File.Exists(mcpTokenFile) || File.GetLastWriteTime(mcpTokenFile) < pTime)
                    {
                        File.Copy(projectTokenFile, mcpTokenFile, true);
                    }
                    hasTokens = true;
                    Console.ForegroundColor = ConsoleColor.Green;
                    Console.WriteLine("      ✓ Tokens OAuth sincronizados automáticamente desde la nube (.garmin_tokens).");
                    Console.ResetColor();
                }
                catch (Exception ex)
                {
                    Console.ForegroundColor = ConsoleColor.DarkYellow;
                    Console.WriteLine("      [Aviso sincronizando tokens]: " + ex.Message);
                    Console.ResetColor();
                }
            }
            else if (File.Exists(userTokenFile) || File.Exists(mcpTokenFile))
            {
                // Si están en el perfil local pero no en el proyecto, sincronizarlos al proyecto para el otro PC
                try
                {
                    string newest = File.Exists(mcpTokenFile) && (!File.Exists(userTokenFile) || File.GetLastWriteTime(mcpTokenFile) > File.GetLastWriteTime(userTokenFile))
                        ? mcpTokenFile
                        : userTokenFile;
                    if (!Directory.Exists(projectTokenDir)) Directory.CreateDirectory(projectTokenDir);
                    File.Copy(newest, projectTokenFile, true);
                    hasTokens = true;
                    Console.ForegroundColor = ConsoleColor.Green;
                    Console.WriteLine("      ✓ Tokens OAuth locales replicados a la nube (.garmin_tokens) para el otro PC.");
                    Console.ResetColor();
                }
                catch { }
            }

            if (hasTokens || Directory.Exists(garminTokenDir) || Directory.Exists(mcpTokenDir))
            {
                Console.ForegroundColor = ConsoleColor.Green;
                Console.WriteLine("      ✓ Tokens OAuth de Garmin activos y listos para sincronizar en este equipo.");
                Console.ResetColor();
            }
            else
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("      ⚠ No se detectaron tokens de Garmin en ninguna de las ubicaciones.");
                Console.WriteLine("        Ejecuta 'Probar Conexion Garmin.exe' si necesitas iniciar sesión.");
                Console.ResetColor();
            }

            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("==================================================================");
            Console.WriteLine("  ✓ ¡ORDENADOR SINCRONIZADO Y LISTO PARA USAR CORTEX RUN!");
            Console.WriteLine("==================================================================");
            Console.ResetColor();

            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.DarkGray;
            Console.WriteLine("Presione cualquier tecla para cerrar esta ventana...");
            Console.ResetColor();
            try
            {
                Console.ReadKey(true);
            }
            catch { }
        }

        static int RunCmd(string workingDir, string command)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c " + command);
                psi.WorkingDirectory = workingDir;
                psi.UseShellExecute = false;
                Process p = Process.Start(psi);
                p.WaitForExit();
                return p.ExitCode;
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("Error ejecutando comando: " + ex.Message);
                Console.ResetColor();
                return 1;
            }
        }

        static string RunCmdCapture(string workingDir, string command)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c " + command);
                psi.WorkingDirectory = workingDir;
                psi.UseShellExecute = false;
                psi.RedirectStandardOutput = true;
                psi.CreateNoWindow = true;
                Process p = Process.Start(psi);
                string output = p.StandardOutput.ReadToEnd();
                p.WaitForExit();
                return output;
            }
            catch
            {
                return "";
            }
        }
    }
}
