import {NetworksFile} from "./types/NetworksFile";

const networks: NetworksFile = {
    "devnet": {
        "abciDockerImageLabel": 'devnet',
        "nodes": {
            "node0.server0.devnet.carmentis.io": {
                "hostname": "node0.server0.devnet.carmentis.io",
                "rpcEndpoint": "https://node0.server0.devnet.carmentis.io",
                "p2pEndpoint": "node0.server0.devnet.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "21276725b766708a24903c016b363d31aa297107"
            },
            "node2.server2.devnet.carmentis.io": {
                "hostname": "node2.server2.devnet.carmentis.io",
                "rpcEndpoint": "https://node2.server2.devnet.carmentis.io",
                "p2pEndpoint": "node2.server2.devnet.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "a1cc9ece24d93515df8b3b44c95d3474893648b1"
            },
            "node3.server3.devnet.carmentis.io": {
                "hostname": "node3.server3.devnet.carmentis.io",
                "rpcEndpoint": "https://node3.server3.devnet.carmentis.io",
                "p2pEndpoint": "node3.server3.devnet.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "8265be99b4d44c050a3e36b2da220a64cc6b78df"
            }
        }
    },
    "testnet": {
        "abciDockerImageLabel": 'testnet',
        "nodes": {
            "ares.testnet.carmentis.io": {
                "hostname": "ares.testnet.carmentis.io",
                "rpcEndpoint": "https://ares.testnet.carmentis.io",
                "p2pEndpoint": "ares.testnet.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "4fefa9f0d683c134dd60e920a334767a3083eba8"
            },
        }
    },
    "mainnet": {
        "abciDockerImageLabel": 'mainnet',
        "nodes": {
            "evandre.carmentis.io": {
                "hostname": "evandre.carmentis.io",
                "rpcEndpoint": "https://evandre.carmentis.io",
                "p2pEndpoint": "evandre.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "a005541da647614adce0ec07dca6a3cc6cc23c80"
            },
            "mercurius.carmentis.io": {
                "hostname": "mercurius.carmentis.io",
                "rpcEndpoint": "https://mercurius.carmentis.io",
                "p2pEndpoint": "mercurius.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "7e773f858d2a6be3a9a51e05262c73f82a944a4e"
            },
            "antevorta.carmentis.io": {
                "hostname": "antevorta.carmentis.io",
                "rpcEndpoint": "https://antevorta.carmentis.io",
                "p2pEndpoint": "antevorta.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "d179e8aaccf8d46c588470ccdc6be3646dc389ed"
            },
            "postvorta.carmentis.io": {
                "hostname": "postvorta.carmentis.io",
                "rpcEndpoint": "https://postvorta.carmentis.io",
                "p2pEndpoint": "postvorta.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": false,
                "nodeId": "fd0fd7c61e3c610defab02989720d13e45eee7b2"
            },
            "seed.carmentis.io": {
                "hostname": "seed.carmentis.io",
                "rpcEndpoint": "https://seed.carmentis.io",
                "p2pEndpoint": "seed.carmentis.io:26656",
                "isGenesis": false,
                "isSeed": true,
                "nodeId": "bc1645505e547f3a52230ce4ba4b81277edad182"
            }
        }
    }
}

export function getDefaultNetworks() {
    return networks;
}
