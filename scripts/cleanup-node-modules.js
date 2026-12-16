import { rm, readdir } from "node:fs/promises";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const startPathArg = args.find((arg) => arg.startsWith("--start-path="));
const startPath = startPathArg ? startPathArg.split("=")[1] : process.cwd();

const resolvedStartPath = resolve(startPath);
console.log(
  `\x1b[36mScanning for node_modules under: ${resolvedStartPath}\x1b[0m`
);

/**
 *
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
async function findNodeModules(dir) {
  /**
   * @type {string[]}
   */
  const found = [];

  /**
   *
   * @param {string} currentDir
   */
  async function scan(currentDir) {
    try {
      const entries = await readdir(currentDir, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.name === "node_modules" && entry.isDirectory()) {
          found.push(entry.parentPath ? entry.parentPath : currentDir);
        }

        if (entry.isDirectory() && !entry.name.startsWith(".")) {
          await scan(`${currentDir}/${entry.name}`);
        }
      }
    } catch {
      // Skip directories we can't read
    }
  }

  await scan(resolvedStartPath);
  return found;
}

try {
  if (!dryRun) {
    await rm("./node_modules", { recursive: true, force: true });
  }
  const targets = await findNodeModules(resolvedStartPath);

  if (targets.length === 0) {
    console.log("\x1b[33mNo node_modules directories found.\x1b[0m");
    process.exit(0);
  }

  console.log(
    `\x1b[32mFound ${targets.length} node_modules directories:\x1b[0m`
  );
  targets.forEach((t) => console.log(` - ${t}/node_modules`));

  if (dryRun) {
    console.log("\x1b[33mDry-run enabled: no deletions performed.\x1b[0m");
    process.exit(0);
  }

  /**
   * @type {Error[]}
   */
  const errors = [];
  for (const t of targets) {
    const targetPath = `${t}/node_modules`;
    try {
      console.log(`\x1b[35mDeleting: ${targetPath}\x1b[0m`);
      await rm(targetPath, { recursive: true, force: true });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      errors.push(err);
      console.log(
        `\x1b[31mFailed to delete: ${targetPath} — ${err.message}\x1b[0m`
      );
    }
  }

  if (errors.length > 0) {
    console.log(`\x1b[31mCompleted with ${errors.length} errors.\x1b[0m`);
    process.exit(1);
  } else {
    console.log(
      "\x1b[32mAll node_modules directories deleted successfully.\x1b[0m"
    );
    process.exit(0);
  }
} catch (error) {
  const err = error instanceof Error ? error : new Error(String(error));
  console.log(`\x1b[31mUnexpected error: ${err.message}\x1b[0m`);
  process.exit(1);
}
