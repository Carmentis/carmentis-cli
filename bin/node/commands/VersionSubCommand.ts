import commander from "commander";
import packageJson from "../../../package.json";

export class VersionSubCommand {
    static register(program: commander.Command) {
        program
            .command("version")
            .description("Display the version of the CLI")
            .action(() => {
                console.log(packageJson.version);
            });
    }
}
