// Loaded before the app when pictures are taken: a Mac in a picture has a name of its own, never that of the machine it runs on.
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
os.hostname = () => process.env.MAC_NAME ?? 'Studio';
syncBuiltinESMExports();
