import { execSync } from 'child_process';

export class Binary {
    static isBinaryAvailable(binary: string): boolean {
        try {
            const command = process.platform === 'win32' ? 'where' : 'which';
            execSync(`${command} ${binary}`, { stdio: 'ignore' });
            return true;
        } catch {
            return false;
        }
    }

    static execute(command: string, ignoreIo: boolean = true) {
        try {
            console.log(`Running ${command}`);
            execSync(`${command}`, { stdio: ignoreIo ? 'ignore' : 'inherit' });
            return true;
        } catch {
            return false;
        }
    }
}
