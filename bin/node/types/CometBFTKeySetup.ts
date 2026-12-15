import * as v from "valibot";

export const COMET_KEY = {
    PUBKEY_ED25519 : "tendermint/PubKeyEd25519",
    PRIVKEY_ED25519: "tendermint/PrivKeyEd25519",
    PUBKEY_MLDSA65 : "cometbft/PubKeyMlDsa65",
    PRIVKEY_MLDSA65: "cometbft/PrivKeyMlDsa65",
};

export const CometBFTP2pKeyDefinitionSchema = v.object({
    priv_key: v.object({
        type: v.picklist([ COMET_KEY.PRIVKEY_ED25519, COMET_KEY.PRIVKEY_MLDSA65 ]),
        value: v.string(),
    }),
});
export type CometBFTP2pKeyDefinition = v.InferOutput<typeof CometBFTP2pKeyDefinitionSchema>;

export const CometBFTValidatorKeyDefinitionSchema = v.object({
    address: v.string(),
    pub_key: v.object({
        type: v.picklist([ COMET_KEY.PUBKEY_ED25519, COMET_KEY.PUBKEY_MLDSA65 ]),
        value: v.string(),
    }),
    priv_key: v.object({
        type: v.picklist([ COMET_KEY.PRIVKEY_ED25519, COMET_KEY.PRIVKEY_MLDSA65 ]),
        value: v.string(),
    }),
});
export type CometBFTValidatorKeyDefinition = v.InferOutput<typeof CometBFTValidatorKeyDefinitionSchema>;

export const CometBFTKeySetupSchema = v.object({
    p2p: v.nullable(CometBFTP2pKeyDefinitionSchema),
    validator: v.nullable(CometBFTValidatorKeyDefinitionSchema),
});
export type CometBFTKeySetup = v.InferOutput<typeof CometBFTKeySetupSchema>;
