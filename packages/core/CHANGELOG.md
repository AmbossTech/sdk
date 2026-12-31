# Changelog

## [0.8.0](https://github.com/AmbossTech/sdk/compare/core-v0.7.0...core-v0.8.0) (2026-12-31)


### Features

* **payments:** hold receives and cltvLimit on send ([941ae68](https://github.com/AmbossTech/sdk/commit/941ae684a1e12e62d46a95512716696494a5b897))

## [0.7.0](https://github.com/AmbossTech/sdk/compare/core-v0.6.0...core-v0.7.0) (2026-12-21)


### Features

* **payments:** add wallet_ids to webhook endpoint types ([#69](https://github.com/AmbossTech/sdk/issues/69)) ([f5532ad](https://github.com/AmbossTech/sdk/commit/f5532ad16b306fedb00c5de1cf06ebbb26aa8702))
* **payments:** pay a receive with a stablecoin [AMB-3893] ([#67](https://github.com/AmbossTech/sdk/issues/67)) ([5466365](https://github.com/AmbossTech/sdk/commit/54663658e7f585b270cbcd8c096b188fc2c82ac0))

## [0.6.0](https://github.com/AmbossTech/sdk/compare/core-v0.5.0...core-v0.6.0) (2026-11-20)


### Features

* **payments:** create checkout links with createReceive [AMB-3750] ([#61](https://github.com/AmbossTech/sdk/issues/61)) ([e8a17af](https://github.com/AmbossTech/sdk/commit/e8a17af55bd91d7899718f95c39ab9cdc3eb7a9a))

## [0.5.0](https://github.com/AmbossTech/sdk/compare/core-v0.4.0...core-v0.5.0) (2026-10-26)


### Features

* **payments:** send amountSats to create_send for zero-amount BOLT11 invoices [AMB-3258] ([#54](https://github.com/AmbossTech/sdk/issues/54)) ([0e51c39](https://github.com/AmbossTech/sdk/commit/0e51c39596ab890990d6fa5ab0e33ad57e515df8))


### Bug Fixes

* **core:** default baseUrl to app.amboss.tech ([#52](https://github.com/AmbossTech/sdk/issues/52)) ([050a08e](https://github.com/AmbossTech/sdk/commit/050a08ec0fd58575f5dd6cdbd13b479f2e31fb50))

## [0.4.0](https://github.com/AmbossTech/sdk/compare/core-v0.3.0...core-v0.4.0) (2026-08-20)


### Features

* **payments:** pre-warm the send path with prepareSend [AMB-3038] ([#42](https://github.com/AmbossTech/sdk/issues/42)) ([bd505a3](https://github.com/AmbossTech/sdk/commit/bd505a3d8acd0d2344d254d045872e7de62962be))

## [0.3.0](https://github.com/AmbossTech/sdk/compare/core-v0.2.0...core-v0.3.0) (2026-08-05)


### Features

* send apollographql client identification headers ([#30](https://github.com/AmbossTech/sdk/issues/30)) ([ae9930d](https://github.com/AmbossTech/sdk/commit/ae9930dcff5502db569dac85f831e0c40ec7f5ab))


### Bug Fixes

* correct repository.url so npm provenance publish succeeds ([#28](https://github.com/AmbossTech/sdk/issues/28)) ([46cff13](https://github.com/AmbossTech/sdk/commit/46cff133d7795066ad10595d674069953fdcdfff))
* put x-release-please-version marker on the same line as SDK_VERSION ([#32](https://github.com/AmbossTech/sdk/issues/32)) ([83f3ba1](https://github.com/AmbossTech/sdk/commit/83f3ba1e90f0c59d63b9d70cc1089eca8a67e8f7))

## [0.2.0](https://github.com/AmbossTech/sdk/compare/core-v0.1.1...core-v0.2.0) (2026-07-31)


### Features

* add CJS build support to core and payments packages [AMB-2845] ([#27](https://github.com/AmbossTech/sdk/issues/27)) ([6b7629f](https://github.com/AmbossTech/sdk/commit/6b7629f288c313a93e52c821d0b84e2dde4392fc))


### Bug Fixes

* clear error when teamId is unresolvable with a service API key ([#23](https://github.com/AmbossTech/sdk/issues/23)) ([ebb4a0a](https://github.com/AmbossTech/sdk/commit/ebb4a0a6f51e438ca888517b1eba70e8caca3656))

## [0.1.1](https://github.com/AmbossTech/sdk/compare/core-v0.1.0...core-v0.1.1) (2026-07-07)


### Bug Fixes

* enforce configured request timeout ([#15](https://github.com/AmbossTech/sdk/issues/15)) ([7fb39c0](https://github.com/AmbossTech/sdk/commit/7fb39c01834772965fe6a7b6cc6941326a1672bc))

## [0.1.0](https://github.com/AmbossTech/sdk/compare/core-v0.0.1...core-v0.1.0) (2026-07-01)


### Features

* distinguish Bearer and service API keys [AMB-2725] ([#7](https://github.com/AmbossTech/sdk/issues/7)) ([c821dba](https://github.com/AmbossTech/sdk/commit/c821dbadc1418cbee5b4e42f28c7db6261609c42))
* initial ambosstech-sdk monorepo ([9b75d43](https://github.com/AmbossTech/sdk/commit/9b75d43578beccf7c9d457434c0debf21d518156))
* resync payments SDK with current rails schema [AMB-2725] ([d10b28e](https://github.com/AmbossTech/sdk/commit/d10b28e70d92bcfa6327c8ec237eabf7904b0523))
* resync payments SDK with current rails schema [AMB-2725] ([f54bf50](https://github.com/AmbossTech/sdk/commit/f54bf50ffcc041ee936480feed434445d217340b))
