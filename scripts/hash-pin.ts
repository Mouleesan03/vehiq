/**
 * Usage:  npm run hash-pin            (prompts for the PIN, hidden)
 *         npm run hash-pin -- 123456  (PIN as argument)
 */
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import readline from "node:readline";

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    // Hide typed characters.
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let muted = false;
    out._writeToOutput = (s: string) => {
      if (!muted) out.output.write(s);
      else if (s.includes("\n")) out.output.write("\n");
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  let pin = process.argv[2];
  if (!pin) {
    pin = await ask("PIN (4–12 digits): ");
    const again = await ask("Repeat: ");
    if (pin !== again) {
      console.error("\nThey don't match. Nothing generated.");
      process.exit(1);
    }
  }
  if (!/^\d{4,12}$/.test(pin)) {
    console.error("The PIN must be 4–12 digits (the login screen is a number pad).");
    process.exit(1);
  }
  const hash = await bcrypt.hash(pin, 12);
  console.log("\n── Vercel → Settings → Environment Variables (paste as-is) ──");
  console.log(`ADMIN_PIN_HASH=${hash}`);
  console.log("\n── .env / .env.local (the $ signs must be escaped) ──");
  console.log(`ADMIN_PIN_HASH=${hash.replace(/\$/g, "\\$")}`);
  console.log("\n── A fresh SESSION_SECRET, if you need one ──");
  console.log(`SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
}

main();
