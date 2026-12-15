import { Binary } from '../utils/Binary';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import {FileManager} from "../utils/FileManager";
import * as os from 'os';


export const COMETBFT_VERSIONS = ['0.38', '0.40'] as const;
export type CometBFTVersion = typeof COMETBFT_VERSIONS[number];
export const DEFAULT_COMETBFT_VERSION: CometBFTVersion = '0.40';

// docker image tag of each supported CometBFT version
const COMETBFT_IMAGE_TAGS: Record<CometBFTVersion, string> = {
    '0.38': 'v0.38.x',
    '0.40': 'v0.40.1',
};

export class CometBFTBinary {

    static getDockerImage(version: CometBFTVersion = DEFAULT_COMETBFT_VERSION): string {
        return `cometbft/cometbft:${COMETBFT_IMAGE_TAGS[version]}`;
    }

    static execute(command: string, home:string = ".", executeInDocker: boolean = true, version: CometBFTVersion = DEFAULT_COMETBFT_VERSION) {
        if (executeInDocker) {
            const resolvedPath = path.resolve(home);
            if (!fs.existsSync(resolvedPath)) {
                throw new Error(`Home path ${resolvedPath} does not exist`);
            }

            const dockerArgs = [
                'run',
                '--rm',
                '-v', `${resolvedPath}:/cometbft`,
                '-u', `${os.userInfo().uid.toString()}:${os.userInfo().gid.toString()}`,
                this.getDockerImage(version),
                `${command}`
            ];

            const result = spawnSync('docker', dockerArgs, { stdio: 'inherit' });

            if (result.error) {
                console.error('Error during docker execution :', result.error);
                process.exit(1);
            };
        } else {
            Binary.execute(command);
        }
    }
    static executeInit(home: string, executeInDocker: boolean = true, version: CometBFTVersion = DEFAULT_COMETBFT_VERSION) {
        if (executeInDocker) {
            // we ensure the provided home is a folder (or create it if not exists)
            const resolvedPath = path.resolve(home);
            if (!fs.existsSync(resolvedPath)) {
                FileManager.ensureDirExistsOrCreate(resolvedPath);
            }

            const dockerArgs = [
                'run',
                '--rm',
                '-v', `${resolvedPath}:/cometbft`,
                '-u', `${os.userInfo().uid.toString()}:${os.userInfo().gid.toString()}`,
                this.getDockerImage(version),
                'init'
            ];

            const result = spawnSync('docker', dockerArgs, { stdio: 'inherit' });

            if (result.error) {
                console.error('Error during docker execution :', result.error);
                process.exit(1);
            }
            //BinaryHandler.execute(`docker run -v ${resolvedPath}:/cometbft -u $UID cometbft/cometbft init`, false );
        } else {
            Binary.execute(`cometbft init --home ${home}`);
        }
    }
}