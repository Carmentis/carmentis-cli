import { writeFile } from "node:fs/promises";
import path from "path";
import { CometBFTKeySetup } from "../types/CometBFTKeySetup";

export class KeyFilesGenerator {
    constructor(private readonly home: string, private readonly keySetup: CometBFTKeySetup) {}

    async generateFiles() {
        if (this.keySetup.p2p !== null) {
            const nodeKeyPath = path.join(this.home, "config", "node_key.json");
            await writeFile(nodeKeyPath, JSON.stringify(this.keySetup.p2p, null, 2));
        }

        if (this.keySetup.validator !== null) {
            const privValidatorKeyPath = path.join(this.home, "config", "priv_validator_key.json");
            await writeFile(privValidatorKeyPath, JSON.stringify(this.keySetup.validator, null, 2));
        }
    }
}
