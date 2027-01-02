# Spec 0181 — Gemini in its own format

- **Status:** Complete 2027-01-02 (accepted the same day: "Also need to add gemini native endpoints support for providers")
- **Scope:** Gemini's own format as a third one a provider can have beside the one of dsh's settings, found, used, shown and removed like Claude's. `plugins/providers` only.
- **Related:** 0180 (one provider, several formats; its rows hold, and its non-goal "Gemini's format as a second one" ends here), 0177 (lanes).

---

## 1. Summary

Some gateways serve Gemini models in Gemini's own format alone. Hookah asked them in OpenAI's and got a refusal. Such a model now goes out in Gemini's format, which dsh speaks already.

## 2. Motivation

The owner, 2027-01-02, with a picture of a failed Measure: "Gemini models do not support /v1/responses. Please use /v1beta/models/{model}:generateContent or :streamGenerateContent instead."

## 3. Current state (verified 2027-01-02, dsh 0.4.0-rc.2)

- dsh's adapter has the format as `google-generative-ai`. It takes the address with its version, such as `https://gateway.example/v1beta`, adds `/models/<model>:streamGenerateContent?alt=sse`, and sends the key as `x-goog-api-key`.
- It sends the level of thinking as a word or as a number of tokens, by the model's name or `compat.thinkingConfig`, asks for the thinking in words, and returns its signatures with the next call.
- Gateways of the "new-api" kind name the format `gemini` at `/api/pricing`. One of the owner's names it for eight models, six of them in no other format. Another serves all its Gemini models in the two other formats.
- `otherOf` in `host/formats.js` gives a provider one further format: Claude's or OpenAI's.

## 4. Goals / Non-goals

**Goals**

- A Gemini model works at a provider that serves it in Gemini's format, without a second provider.
- What was found, removed or typed for the two other formats stays as it is.

**Non-goals**

- Further formats for a provider whose settings are in Gemini's format.
- Asking a model in Gemini's format for its levels of thinking, one by one.
- Models that make pictures or films.

## 5. Design

The decision rows are in [decisions.yaml](decisions.yaml).

`othersOf(profile)` takes the place of `otherOf`: the formats a provider could have beside the one of its settings, each with the id of its place. `other` stays Claude's or OpenAI's; `gemini` is new. What is kept of `other` stays where it is in the record, and `gemini` has `{ found?, off?, tried? }` under its own name, so a store written before this is read as it was.

A look asks for each format of its own. What one of them has shown is kept also where the other did not answer.

The page has one line for each format nobody found yet, instead of one for "the other".

## 6. Alternatives rejected

- **Reading the refusal and turning to the other format in the middle of a call:** the words differ with every gateway, and a wrong guess sends the same call twice.

## 7. Phasing

1. **P1:** all of it, with README and CHANGELOG.
