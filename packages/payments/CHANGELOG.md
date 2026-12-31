# Changelog

## [1.6.0](https://github.com/AmbossTech/sdk/compare/payments-v1.5.0...payments-v1.6.0) (2026-12-31)


### Features

* **payments:** hold receives and cltvLimit on send ([941ae68](https://github.com/AmbossTech/sdk/commit/941ae684a1e12e62d46a95512716696494a5b897))

## [1.5.0](https://github.com/AmbossTech/sdk/compare/payments-v1.4.0...payments-v1.5.0) (2026-12-21)


### Features

* **payments:** add wallet_ids to webhook endpoint types ([#69](https://github.com/AmbossTech/sdk/issues/69)) ([f5532ad](https://github.com/AmbossTech/sdk/commit/f5532ad16b306fedb00c5de1cf06ebbb26aa8702))
* **payments:** pay a receive with a stablecoin [AMB-3893] ([#67](https://github.com/AmbossTech/sdk/issues/67)) ([5466365](https://github.com/AmbossTech/sdk/commit/54663658e7f585b270cbcd8c096b188fc2c82ac0))

## [1.4.0](https://github.com/AmbossTech/sdk/compare/payments-v1.3.0...payments-v1.4.0) (2026-11-22)


### Features

* **payments:** optional feeLimitSats on send and retryPayment [AMB-3730] ([#59](https://github.com/AmbossTech/sdk/issues/59)) ([f5d9bce](https://github.com/AmbossTech/sdk/commit/f5d9bce460d1138238c94c129e625dcfb915a296))


### Bug Fixes

* **payments:** call the team password the vault password ([#63](https://github.com/AmbossTech/sdk/issues/63)) ([3730864](https://github.com/AmbossTech/sdk/commit/373086489199af0cf92d126396e8df1baacfc7f7))

## [1.3.0](https://github.com/AmbossTech/sdk/compare/payments-v1.2.0...payments-v1.3.0) (2026-11-20)


### Features

* **payments:** create checkout links with createReceive [AMB-3750] ([#61](https://github.com/AmbossTech/sdk/issues/61)) ([e8a17af](https://github.com/AmbossTech/sdk/commit/e8a17af55bd91d7899718f95c39ab9cdc3eb7a9a))

## [1.2.0](https://github.com/AmbossTech/sdk/compare/payments-v1.1.1...payments-v1.2.0) (2026-10-26)


### Features

* add Transactions findOne/findMany [AMB-2992] ([#49](https://github.com/AmbossTech/sdk/issues/49)) ([8947588](https://github.com/AmbossTech/sdk/commit/8947588ca1ed007625137ba0a684142fa43ee48d))
* **payments:** add optional allowSelfPayment to send [AMB-3241] ([#56](https://github.com/AmbossTech/sdk/issues/56)) ([93614bc](https://github.com/AmbossTech/sdk/commit/93614bc85bcbf1abb0fd5313dccd4c4765e0705f))
* **payments:** reuse cached credentials in send [AMB-3309] ([#57](https://github.com/AmbossTech/sdk/issues/57)) ([3791990](https://github.com/AmbossTech/sdk/commit/3791990a851798e7e18a78531bc1163e689196ae))
* **payments:** send amountSats to create_send for zero-amount BOLT11 invoices [AMB-3258] ([#54](https://github.com/AmbossTech/sdk/issues/54)) ([0e51c39](https://github.com/AmbossTech/sdk/commit/0e51c39596ab890990d6fa5ab0e33ad57e515df8))


### Bug Fixes

* **core:** default baseUrl to app.amboss.tech ([#52](https://github.com/AmbossTech/sdk/issues/52)) ([050a08e](https://github.com/AmbossTech/sdk/commit/050a08ec0fd58575f5dd6cdbd13b479f2e31fb50))
* patch known dependency CVEs [AMB-3486] ([#58](https://github.com/AmbossTech/sdk/issues/58)) ([5558e90](https://github.com/AmbossTech/sdk/commit/5558e90c7ea83392fb672aa326a88a0e026d6544))
* **payments:** correct BTC precision in webhook test fixture ([#53](https://github.com/AmbossTech/sdk/issues/53)) ([7b177f3](https://github.com/AmbossTech/sdk/commit/7b177f34e6fba49cbef8ff04343612b28f78dde8))
* **payments:** require password for all sends [AMB-3265] ([#55](https://github.com/AmbossTech/sdk/issues/55)) ([bb50f3b](https://github.com/AmbossTech/sdk/commit/bb50f3bdf3d692c28fd0304cea766cc5fa987a91))

## [1.1.1](https://github.com/AmbossTech/sdk/compare/payments-v1.1.0...payments-v1.1.1) (2026-08-20)


### Bug Fixes

* **payments:** move Argon2 KDF off the event loop ([#43](https://github.com/AmbossTech/sdk/issues/43)) ([15fa460](https://github.com/AmbossTech/sdk/commit/15fa46003feb393283327c448f38af1adfbccc0a))

## [1.1.0](https://github.com/AmbossTech/sdk/compare/payments-v1.0.3...payments-v1.1.0) (2026-08-20)


### Features

* **payments:** pre-warm the send path with prepareSend [AMB-3038] ([#42](https://github.com/AmbossTech/sdk/issues/42)) ([bd505a3](https://github.com/AmbossTech/sdk/commit/bd505a3d8acd0d2344d254d045872e7de62962be))

## [1.0.3](https://github.com/AmbossTech/sdk/compare/payments-v1.0.2...payments-v1.0.3) (2026-08-18)


### Bug Fixes

* return already-completed send without re-paying on the node [AMB-2985] ([#39](https://github.com/AmbossTech/sdk/issues/39)) ([55e637e](https://github.com/AmbossTech/sdk/commit/55e637eccd9a64d285d9651acb00a9e345926647))

## [1.0.2](https://github.com/AmbossTech/sdk/compare/payments-v1.0.1...payments-v1.0.2) (2026-08-17)


### Bug Fixes

* send a fixed fee limit on Transactions.send [AMB-2979] ([#37](https://github.com/AmbossTech/sdk/issues/37)) ([98bf969](https://github.com/AmbossTech/sdk/commit/98bf969e543e5692f1932b8e7018959cfa17d336))

## [1.0.1](https://github.com/AmbossTech/sdk/compare/payments-v1.0.0...payments-v1.0.1) (2026-08-10)


### Bug Fixes

* prioritize litd socket in selectSendNode for all payment types ([#35](https://github.com/AmbossTech/sdk/issues/35)) ([6a3275d](https://github.com/AmbossTech/sdk/commit/6a3275dce383468f146d7755b51755ff77204e9f))

## [1.0.0](https://github.com/AmbossTech/sdk/compare/payments-v0.3.0...payments-v1.0.0) (2026-08-07)


### ⚠ BREAKING CHANGES

* remove fee limit from Transactions.send ([#33](https://github.com/AmbossTech/sdk/issues/33))

### Bug Fixes

* remove fee limit from Transactions.send ([#33](https://github.com/AmbossTech/sdk/issues/33)) ([929c283](https://github.com/AmbossTech/sdk/commit/929c283ec555bca20d5031ece1290a0819038a82))

## [0.3.0](https://github.com/AmbossTech/sdk/compare/payments-v0.2.0...payments-v0.3.0) (2026-08-05)


### Features

* add simple types to SDK [AMB-2886] ([#31](https://github.com/AmbossTech/sdk/issues/31)) ([e730beb](https://github.com/AmbossTech/sdk/commit/e730beb2dc2f41aa80ad4a9cd2a0e62c8ac546f3))


### Bug Fixes

* correct repository.url so npm provenance publish succeeds ([#28](https://github.com/AmbossTech/sdk/issues/28)) ([46cff13](https://github.com/AmbossTech/sdk/commit/46cff133d7795066ad10595d674069953fdcdfff))

## [0.2.0](https://github.com/AmbossTech/sdk/compare/payments-v0.1.1...payments-v0.2.0) (2026-07-31)


### Features

* add CJS build support to core and payments packages [AMB-2845] ([#27](https://github.com/AmbossTech/sdk/issues/27)) ([6b7629f](https://github.com/AmbossTech/sdk/commit/6b7629f288c313a93e52c821d0b84e2dde4392fc))
* add receive option to Payments SDK [AMB-2753] ([ae56d6f](https://github.com/AmbossTech/sdk/commit/ae56d6fe5fa5a0f19bcfbe83efb9b29ed2ffbbda))


### Bug Fixes

* clear error when teamId is unresolvable with a service API key ([#23](https://github.com/AmbossTech/sdk/issues/23)) ([ebb4a0a](https://github.com/AmbossTech/sdk/commit/ebb4a0a6f51e438ca888517b1eba70e8caca3656))
* **payments:** surface payment preimage on send result [AMB-2789] ([#25](https://github.com/AmbossTech/sdk/issues/25)) ([944f494](https://github.com/AmbossTech/sdk/commit/944f494c88793108a86da0a301bd1f39a8d3a580))

## [0.1.1](https://github.com/AmbossTech/sdk/compare/payments-v0.1.0...payments-v0.1.1) (2026-07-07)


### Bug Fixes

* translate resource-call errors into ApiError ([#18](https://github.com/AmbossTech/sdk/issues/18)) ([82407cc](https://github.com/AmbossTech/sdk/commit/82407ccf3880988b35c02d637ec8a32db211860e))

## [0.1.0](https://github.com/AmbossTech/sdk/compare/payments-v0.0.1...payments-v0.1.0) (2026-07-01)


### Features

* add payment sending to the SDK [AMB-2725] ([235a820](https://github.com/AmbossTech/sdk/commit/235a82013461f5f9fd4fcd1e85157f53ba3b079e))
* add payment sending to the SDK [AMB-2725] ([aee9148](https://github.com/AmbossTech/sdk/commit/aee914809d7ab6529c3be0ad88146d86b66f404e))
* distinguish Bearer and service API keys [AMB-2725] ([#7](https://github.com/AmbossTech/sdk/issues/7)) ([c821dba](https://github.com/AmbossTech/sdk/commit/c821dbadc1418cbee5b4e42f28c7db6261609c42))
* expand PaymentsWallet fragment with asset, environment, and nodes fields [AMB-2672] ([#2](https://github.com/AmbossTech/sdk/issues/2)) ([920c4c5](https://github.com/AmbossTech/sdk/commit/920c4c530261d90439889a978792a501d950b0b1))
* initial ambosstech-sdk monorepo ([9b75d43](https://github.com/AmbossTech/sdk/commit/9b75d43578beccf7c9d457434c0debf21d518156))
* resync payments SDK with current rails schema [AMB-2725] ([d10b28e](https://github.com/AmbossTech/sdk/commit/d10b28e70d92bcfa6327c8ec237eabf7904b0523))
* resync payments SDK with current rails schema [AMB-2725] ([f54bf50](https://github.com/AmbossTech/sdk/commit/f54bf50ffcc041ee936480feed434445d217340b))
* support sandbox sends — create_send only, no node payment [AMB-2725] ([3c9a00b](https://github.com/AmbossTech/sdk/commit/3c9a00bea99ffb1824be7aa046636e291398280f))


### Bug Fixes

* base64-encode taproot group_key for litd send-payment [AMB-2725] ([787aa7d](https://github.com/AmbossTech/sdk/commit/787aa7d0b3a29d8a8a814d1ca508e016d3d4548e))
* correct litd asset send-payment request (endpoint + body) + diagnostics [AMB-2725] ([37cedab](https://github.com/AmbossTech/sdk/commit/37cedab520ce368cc825e3f010efe70f47fdccfc))
