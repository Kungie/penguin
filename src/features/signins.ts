// Where other programs keep sign-ins, keys and private things of yours. An agent never needs them to read code, so a look at them is always a question.
import { homedir } from 'node:os';
import { join } from 'node:path';

/** For commands on the network, once you allowed one: what `ssh`, `gh`, `npm` and the tools of clouds sign in with. */
const TOOLS = ['.ssh', '.config/gh', '.config/gcloud', '.config/git/credentials', '.aws', '.azure', '.kube', '.docker/config.json', '.npmrc', '.netrc', '.pypirc', '.git-credentials', '.cargo/credentials', '.cargo/credentials.toml', '.gem/credentials', '.terraform.d', 'Library/Keychains'];
/** For no command in the sandbox. */
const NEVER = ['.gnupg', '.password-store', '.local/share/keyrings', '.zsh_history', '.bash_history', '.claude/.credentials.json', '.codex/auth.json', '.gemini/oauth_creds.json', '.pi/agent/auth.json', '.waddle-there/data', '.mozilla', '.config/google-chrome', '.config/chromium', '.config/BraveSoftware', '.config/microsoft-edge', '.config/1Password',
  'Library/Safari', 'Library/Cookies', 'Library/Messages', 'Library/Mail', 'Library/Containers/com.apple.Safari', 'Library/Group Containers/2BUA8C4S2C.com.1password', ...['Google/Chrome', 'Chromium', 'BraveSoftware', 'Microsoft Edge', 'Firefox', 'Arc', 'Vivaldi', 'com.operasoftware.Opera', '1Password', 'Bitwarden'].map((n) => `Library/Application Support/${n}`)];

export const signIns = (online = false) => [...(online ? [] : TOOLS), ...NEVER].map((p) => join(homedir(), p));
/** Programs that live in the home folder. What a friend starts sees these and the project, and nothing else of yours. */
export const programs = () => ['.nvm', '.fnm', '.local/share/fnm', '.volta', '.asdf', '.local/share/mise', '.local/bin', '.local/share/uv', '.pyenv', '.rbenv', '.sdkman', '.bun/bin', '.deno/bin', '.rustup', '.cargo/bin', '.cargo/registry', 'go/bin', 'go/pkg', 'Library/pnpm', '.gitconfig', '.config/git/config', '.config/git/ignore'].map((p) => join(homedir(), p));
