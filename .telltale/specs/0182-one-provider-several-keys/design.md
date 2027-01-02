# Spec 0182 — One provider, several keys

- **Status:** Complete 2027-01-02 (accepted the same day, the owner's pick on the canvas: "1A.")
- **Scope:** a provider that is set up once can have further keys, each with a name, the models it is for and, where the provider publishes them, its route. Each key is a seller of its own for lanes, prices and speed. `plugins/providers` only; dsh's settings keep the provider and its first key as they are.
- **Related:** 0180 (formats; its non-goal of a second key ends here), 0181, 0177 (lanes and sellers), 0178 (the page of a model). Canvas: "One provider, several keys", boards 1A, 2, 3, 4 and the menu.

---

## 1. Summary

Some gateways tie a key to a route: one key serves Claude, another GPT, and each route has its own price. Until now that took a provider for each key. Now further keys stand under the one provider, and a call goes out with the key its seller stands for.

## 2. Motivation

The owner, 2027-01-02: "right now smart token is used to support claude and openai models on one key. Most likely I should be able to get a proper answer if I select routes manually again - but can we add support for multiple keys per provider and avoid duplicating providers?"

## 3. Current state (verified 2027-01-02, dsh 0.4.0-rc.2)

- A profile of `dsh-llm-pi-ai` has one `apiKeyEnv`. A route registered with `ctx.piAiProviders` has its own.
- Hookah registers such routes for the formats of a provider (0180). `routeOf` copies the provider's `apiKeyEnv`.
- `ctx.credentials` has `resolve`, `set` and `unset`; Hookah keeps its Console sign-in there.
- A seller inside a provider exists for AI Exchange: `keyOf({ provider, model, seller })`, prices as `<model>@<seller>`, a lane for one seller, speed and use by seller.
- The gateway's `/api/pricing`, read daily for the formats, also has `group_ratio` (`{ [route]: factor }`), `usable_group` (`{ [route]: words }`), and by model `enable_groups`, `input_price` in dollars for 1M tokens, `completion_ratio`, `cache_ratio` and `create_cache_ratio`. Nothing there or in an answer says which route a key has.

## 4. Goals / Non-goals

**Goals**

- Several keys under one provider, one line, one balance.
- Two keys with the same model stand side by side, with their own price, speed and switch.
- What ran before with the first key keeps its history.

**Non-goals**

- Keys of different accounts: the balance shown is that of the first key.
- Further keys for AI Exchange, where sellers are chosen by rules, and for providers dsh knows by itself.
- Finding out the route of a key.

## 5. Design

The decision rows are in [decisions.yaml](decisions.yaml).

### 5.1 What is kept

`store.json` gains `keys: { [provider]: { at, first?: { route?, models? }, more: [{ id, name, ref, route?, models }] } }`. `at` is the address in dsh's settings, as for formats: with another address none of it counts, so no key goes to an address it was not given for. The key itself is in dsh's key store under `ref`, never in `store.json`, an answer or a log.

### 5.2 Who sells

Each further key is a seller `key:<id>` of its models. The first key is the seller without a name inside, as before; with `first.models` it sells only those. A call for a model of the provider outside a lane goes with the first key where that has the model, else with the first further key that has it.

### 5.3 The routes

A further key needs a route of dsh for each place its models are asked at, also for the one of dsh's settings: `hookah-format:<provider>:<place>@<key>`, with the key's `ref` as `apiKeyEnv`. Everything else of 0180 holds for it.

### 5.4 The price

Where the provider publishes its routes with prices in dollars, a key with a route costs the list price times the route's factor. Otherwise it costs what the provider costs. A price the owner typed for the seller counts before both.

### 5.5 The page

Board 1A: the row "Key" becomes "Keys" with a line each once there is a second one. Boards 2 and 3 are the dialog, board 4 the page of a model.

## 6. Alternatives rejected

- **One key for each model (board 1B):** two routes of one model could not be compared, and lanes could not change between them.
- **A provider in dsh's settings for each key:** what the owner wants to be rid of.

## 7. Phasing

1. **P1, the host:** what is kept, routes, sellers, prices, and the page's actions.
2. **P2, the page:** boards 1A, 2, 3, 4 and the menu, CHANGELOG.

## 8. Risks

- A wrong route chosen by the owner shows a wrong price; nothing can check it.
- Without this plugin dsh has the first key alone.
