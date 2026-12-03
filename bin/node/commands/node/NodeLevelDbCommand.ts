import commander from "commander";
import { SafeCommandRunner } from "../safeCommandRunner";
import { LevelDbShell } from '../../services/node/LevelDbShell';
import path from 'node:path';

export class NodeLevelDbCommand {
    static register(program: commander.Command) {
        program
            .command('ldb')
            .description('Launch a LevelDB shell')
            .option('--path <path>', 'Path to the LevelDB directory', '.')
            .action(async (options) =>  {
                await SafeCommandRunner.safeRun(async () => {
                    const schemaPath = path.join(
                        __dirname,
                        '..',
                        '..',
                        'leveldb-schemas',
                        'db_schemas.json'
                    );
                    const shell = await LevelDbShell.open({
                        path: path.resolve(options.path),
                        schemaPath,
                    });
                    await shell.run();
                })
            })
    }
}
