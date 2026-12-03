# Changelog

Release pull requests are opened by release-please from conventional commits on `main`. See [docs/RELEASE.md](docs/RELEASE.md).

## [0.10.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.9.0...an-alq-v0.10.0) (2026-12-03)


### Features

* add the elk waterfall training series ([1ca262e](https://github.com/anthonygenovese/an-alq/commit/1ca262efe88427fb759708e662aee8a0bae2cca7))
* elk 10-series waterfall training sim ([7c3c1f8](https://github.com/anthonygenovese/an-alq/commit/7c3c1f83d1f4f7367f457eb87826481361ee1a40))
* **sim:** waterfall play-mode developer option (start, once, inview, hold) ([#59](https://github.com/anthonygenovese/an-alq/issues/59)) ([8883309](https://github.com/anthonygenovese/an-alq/commit/88833093226990d55d85716bb3bbbc8479a72384))
* **web:** add a simulated screenshot intro on the range ([#60](https://github.com/anthonygenovese/an-alq/issues/60)) ([2db73c8](https://github.com/anthonygenovese/an-alq/commit/2db73c851d7237b8cb05432203d4f41aba3cd282))
* **web:** add decay circle, source chips, and view styles ([fc6e479](https://github.com/anthonygenovese/an-alq/commit/fc6e479d106db0e0055974978d6f04cd49f0495a))
* **web:** add decay ring, decay clock hook, and watch card ([61fcdcc](https://github.com/anthonygenovese/an-alq/commit/61fcdccb8c3b3850e62b10fe289cd0b4007ec96f))
* **web:** add event calendar, view banner, and server-side public view ([0fdaf94](https://github.com/anthonygenovese/an-alq/commit/0fdaf943e70fd81679dbfae63ca60ca2d7f8b855))
* **web:** add Morning Briefing cards and pass stripped cards as props ([5adc212](https://github.com/anthonygenovese/an-alq/commit/5adc2125e6be0f197da271b0e542cbe192fb7896))
* **web:** add pitch detector, tone source, and shared time-decay module ([be4b61e](https://github.com/anthonygenovese/an-alq/commit/be4b61e64714f6a48702493f10fbd438905f07f9))
* **web:** add relay live view, feed archive, tuner screen, and feed.xml ([14f376a](https://github.com/anthonygenovese/an-alq/commit/14f376a4563c1f7c8104f59438ec05d69291bd93))
* **web:** add watch bot registry, personality strip transform, view config, and event parser ([42ad9a3](https://github.com/anthonygenovese/an-alq/commit/42ad9a3cf3fb8578277c3d49b085172287ab54fc))
* **web:** add watch-bot data layer, RSS builder, and decay tests ([27b9285](https://github.com/anthonygenovese/an-alq/commit/27b928521d1dda52aff0146687341f7c60071a92))
* **web:** civic card layout, opt-in/opt-out notes, sample tags ([d55b1b7](https://github.com/anthonygenovese/an-alq/commit/d55b1b7df4eb58e887bae4463c7dbfa5ebcb6a4c))
* **web:** Civic Watch source with sample public-office cards ([2f83a87](https://github.com/anthonygenovese/an-alq/commit/2f83a87b766d7435e29c3aadf1989c5c39603d4d))
* **web:** disclaimer line on X-source cards; data and event comments ([0dfe94a](https://github.com/anthonygenovese/an-alq/commit/0dfe94ae9145c66d604c15cb3d0e44fcb2fe7cf3))
* **web:** gate owner views to preview and dev, wire the event calendar flag ([0822f52](https://github.com/anthonygenovese/an-alq/commit/0822f5297b7ce99fd55ce26d9302e242d25dd649))
* **web:** Lumber lock guard script; refresh --lumber-scope canada (default) with privacy-strip checks; Monday refresh procedure ([a2bae8d](https://github.com/anthonygenovese/an-alq/commit/a2bae8d40e37fcb7ca8a243da8870192d1575295))
* **web:** one public output for RELAY and FEED ([c3fc424](https://github.com/anthonygenovese/an-alq/commit/c3fc4241a3e27661c5910b175c45bf7be86c833b))
* **web:** pages and feed.xml read cards directly; drop disclaimer style ([957b2c2](https://github.com/anthonygenovese/an-alq/commit/957b2c25a772eebbdd486280e77986663355908f))
* **web:** RELAY, FEED and feed.xml include Civic Watch samples ([f1ab9dd](https://github.com/anthonygenovese/an-alq/commit/f1ab9dd9374aa883d7a8d169f870f9f9cfeb9df0))
* **web:** remove watched X personality cards and the disclaimer line ([288e2c5](https://github.com/anthonygenovese/an-alq/commit/288e2c5e4eb6c63510596b1d9f045a5637190284))
* **web:** show Red Team's PR [#75](https://github.com/anthonygenovese/an-alq/issues/75) pass as a RELAY card ([#76](https://github.com/anthonygenovese/an-alq/issues/76)) ([e2faf3b](https://github.com/anthonygenovese/an-alq/commit/e2faf3b9ca31e33f8e32a7d73de1fb5da8b78df3))
* **web:** TUNE piano tuner, FEED and RSS, locked Lumber tab, RELAY watch cards, event calendar ([9f6d1c7](https://github.com/anthonygenovese/an-alq/commit/9f6d1c7ca69f9ca20f8240369c3b29aa20edc820))
* **web:** wire TUNE and FEED tabs and switch RELAY to watch cards ([f6f2fce](https://github.com/anthonygenovese/an-alq/commit/f6f2fce96639e314bf8c656c6873749b9b2904f6))
* **web:** X-source config with disclaimer and auto-stop; drop name stripping ([1093aa5](https://github.com/anthonygenovese/an-alq/commit/1093aa5e39c0362d5760903be5e1319310e49168))


### Bug Fixes

* **deps:** bump cross-spawn and glob for GHSA advisories ([721ba9d](https://github.com/anthonygenovese/an-alq/commit/721ba9d20b0084f59b0c005e5449444b935c938d))
* **deps:** bump cross-spawn and glob for GHSA advisories ([3ff16fa](https://github.com/anthonygenovese/an-alq/commit/3ff16fa4dfed2babdc48631cb123037a1f6a67fb))
* **deps:** override vulnerable tar@7.5.22 (GHSA-25mm-r35j-6hgm) ([#84](https://github.com/anthonygenovese/an-alq/issues/84)) ([15a9e84](https://github.com/anthonygenovese/an-alq/commit/15a9e84fa669c5a58f0440bd2673ce9ffeca61be))
* **range:** load the waterfall directly and remove the range intro ([#74](https://github.com/anthonygenovese/an-alq/issues/74)) ([a0df6fd](https://github.com/anthonygenovese/an-alq/commit/a0df6fdcdc050f13b80df5fba3fe9cc30bb7dec4))
* **sim,web:** waterfall box stays dark in light mode; intro marks seen on start, ?intro=1 off on production, touch-safe recenter, short pause fade ([42d7a53](https://github.com/anthonygenovese/an-alq/commit/42d7a53645353e5055a2e51fb5678132c911d130))
* **web:** 100dvh to 100svh, list min-heights, no toggle slide; inline VERCEL_ENV for the intro ([eca5e88](https://github.com/anthonygenovese/an-alq/commit/eca5e88a04ef03d143cf04e17bdd1d3394001ed2))
* **web:** add an RSS subscribe page and a frosted moving theme toggle ([80052da](https://github.com/anthonygenovese/an-alq/commit/80052da6aaaa03bbd1e6b6a3890a39b97ed652b1))
* **web:** add the RSS subscribe page and app error screen ([97fead3](https://github.com/anthonygenovese/an-alq/commit/97fead39927d5fc4060b86c30c86b0879ea6aa90))
* **web:** allow same-origin microphone for TUNE and cover new pages in privacy test ([4a7d337](https://github.com/anthonygenovese/an-alq/commit/4a7d337ed4cd71275b4eb9080ea79500cc77ee1c))
* **web:** give the pinned theme toggle a frosted glass fill ([8961ac8](https://github.com/anthonygenovese/an-alq/commit/8961ac8633543c67fb1dbe6334bb7df90a16113e))
* **web:** keep production toggle slots and clear the tuner meter ([8978015](https://github.com/anthonygenovese/an-alq/commit/89780151c6497b5069e0bdeec1356185f601e3f1))
* **web:** keep the feed and relay toggle in production's slot ([ae919e9](https://github.com/anthonygenovese/an-alq/commit/ae919e9b4cb0b32913eb97f65fb14dd905e91223))
* **web:** keep the pinned theme toggle clear of scrolling controls ([65cbe0e](https://github.com/anthonygenovese/an-alq/commit/65cbe0ece9f492a7766507eae069e6b68eff6f57))
* **web:** keep the range waterfall drawing through the intro ([#63](https://github.com/anthonygenovese/an-alq/issues/63)) ([603e575](https://github.com/anthonygenovese/an-alq/commit/603e57581fbf0ad14b49bde4f3bcfa1211518565))
* **web:** Lumber output guard finds the build wherever the host adapter puts it, and fails closed when no /lumber page is found ([585aa3d](https://github.com/anthonygenovese/an-alq/commit/585aa3dd1ba87854f332b2806aef188b689331ae))
* **web:** Lumber output guard reads Vercel adapter output (&lt;distDir&gt;/output) ([e74219c](https://github.com/anthonygenovese/an-alq/commit/e74219cdfea573f61f937c4b125965adcea782e5))
* **web:** pin the theme toggle and add an RSS subscribe page ([2408973](https://github.com/anthonygenovese/an-alq/commit/24089731a1f89e81c945cf8b1358c7d72539db52))
* **web:** plain Sample label in calendar items ([c6f3b1d](https://github.com/anthonygenovese/an-alq/commit/c6f3b1dc5580c2d98a7aadc6290d0222887a226b))
* **web:** range intro component (seen on start, recenter only off-screen and never on touch, pause fade) and range loading line reserves space ([a8532a6](https://github.com/anthonygenovese/an-alq/commit/a8532a6b9fc5c91de7162e02c6c566da6df7a1c7))
* **web:** remove duplicate privacy link ([9af914d](https://github.com/anthonygenovese/an-alq/commit/9af914dda02c0933b591f41929e475560d1b7484))
* **web:** remove duplicate privacy link ([75b7751](https://github.com/anthonygenovese/an-alq/commit/75b77515dea47fd6fef10eefd2af6d4e78c44b57))
* **web:** remove the theme-toggle placement DOM helper ([72baf7f](https://github.com/anthonygenovese/an-alq/commit/72baf7f30c6e95c3dcf88c44142479b8e8ba008d))
* **web:** remove the theme-toggle placement library ([6c18bfd](https://github.com/anthonygenovese/an-alq/commit/6c18bfd99754cb10b20d8cd20c789d2152ffea07))
* **web:** resolve .js imports to .ts in Next dev server ([#83](https://github.com/anthonygenovese/an-alq/issues/83)) ([ae0004e](https://github.com/anthonygenovese/an-alq/commit/ae0004e40dbffbf6a8a3cff72c2142495e551093))
* **web:** restore the theme toggle placement engine from main ([a1317dd](https://github.com/anthonygenovese/an-alq/commit/a1317dd178ef363382acaadf63f6603cdcc9e61a))
* **web:** restore the toggle home slot and keep the glass gutter ([08de69c](https://github.com/anthonygenovese/an-alq/commit/08de69cb33b678f42beb1dcbce0e9019c1785ea7))
* **web:** theme switch repositions only on route change and resize; keeps off the tuner meter ([11f6807](https://github.com/anthonygenovese/an-alq/commit/11f6807abdcd5bea2e8f95ee4109d2ba831f800c))

## [0.9.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.8.0...an-alq-v0.9.0) (2026-11-29)


### Features

* **web:** enter the home page through the node button ([#53](https://github.com/anthonygenovese/an-alq/issues/53)) ([4bf8a99](https://github.com/anthonygenovese/an-alq/commit/4bf8a99d69b3d8e3d75ae28746532ff7228ad5e8))


### Bug Fixes

* **sim:** stop the waterfall canvas blanking on mobile Safari ([#56](https://github.com/anthonygenovese/an-alq/issues/56)) ([eff0dee](https://github.com/anthonygenovese/an-alq/commit/eff0deebd7f23dab09aab04ffb8888b884168ef0))
* **web:** floating privacy link that clears in-app browser chrome ([#57](https://github.com/anthonygenovese/an-alq/issues/57)) ([ca26137](https://github.com/anthonygenovese/an-alq/commit/ca261377223069208f024b861b9c61aaeae3e139))
* **web:** keep light mode working in Instagram's browser ([#55](https://github.com/anthonygenovese/an-alq/issues/55)) ([a0e8248](https://github.com/anthonygenovese/an-alq/commit/a0e82486b7f443dd820b782d27218a15d027fb04))

## [0.8.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.7.0...an-alq-v0.8.0) (2026-11-26)


### Features

* **web:** add a /lander overview page ([#44](https://github.com/anthonygenovese/an-alq/issues/44)) ([b7bbfcc](https://github.com/anthonygenovese/an-alq/commit/b7bbfcc8fd95ed6f8e3636fcd2e3eb52389f8eba))
* **web:** make the lander4 business card the homepage ([#48](https://github.com/anthonygenovese/an-alq/issues/48)) ([c3caf0e](https://github.com/anthonygenovese/an-alq/commit/c3caf0e4e358f45f3b08bc85637394a33b3181b4))
* **web:** prototype an adaptive theme toggle position ([#50](https://github.com/anthonygenovese/an-alq/issues/50)) ([38920d1](https://github.com/anthonygenovese/an-alq/commit/38920d1d06c2274eafb0d763b61a1c0fbc4f217b))
* **web:** show the node signal on every route ([#51](https://github.com/anthonygenovese/an-alq/issues/51)) ([a9b7faf](https://github.com/anthonygenovese/an-alq/commit/a9b7faf7c29b471127c9a3f516997f90f8abf78d))


### Bug Fixes

* **web:** keep the chosen theme on every route ([#49](https://github.com/anthonygenovese/an-alq/issues/49)) ([9c2837d](https://github.com/anthonygenovese/an-alq/commit/9c2837dab691f5c0a36ad697108098e5761e2eca))

## [0.7.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.6.0...an-alq-v0.7.0) (2026-11-25)


### Features

* **relay:** source switch, off by default ([#36](https://github.com/anthonygenovese/an-alq/issues/36)) ([19a884a](https://github.com/anthonygenovese/an-alq/commit/19a884ab93ff864f64560b04ad065b3f5db7d08c))
* **web:** add cookieless analytics and a privacy page ([#42](https://github.com/anthonygenovese/an-alq/issues/42)) ([1b46080](https://github.com/anthonygenovese/an-alq/commit/1b460805766752b348975deb3a3ae189e163d539))

## [0.6.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.5.0...an-alq-v0.6.0) (2026-11-22)


### Features

* **sim:** add definition nodes for TDOA, FHSS, and collateral ([#25](https://github.com/anthonygenovese/an-alq/issues/25)) ([b423acb](https://github.com/anthonygenovese/an-alq/commit/b423acb899bfd200ba258395566ae37b8f1348f1))
* **web:** add a light theme toggle on the home page ([#30](https://github.com/anthonygenovese/an-alq/issues/30)) ([9e2984b](https://github.com/anthonygenovese/an-alq/commit/9e2984b57f22f5ee668f8133316c4aee78cf7a6c))


### Bug Fixes

* **mcp:** report package version from package.json on /healthz ([#28](https://github.com/anthonygenovese/an-alq/issues/28)) ([77fa1d9](https://github.com/anthonygenovese/an-alq/commit/77fa1d921d61a26f1825e52e2a317adbda275412))

## [0.5.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.4.0...an-alq-v0.5.0) (2026-11-22)


### Features

* **sim:** add tier engine and first T2 geolocation-grid node ([#23](https://github.com/anthonygenovese/an-alq/issues/23)) ([d7d7ebd](https://github.com/anthonygenovese/an-alq/commit/d7d7ebd2af86750601e313f85086b8c0c01c877b))

## [0.4.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.3.0...an-alq-v0.4.0) (2026-11-22)


### Features

* light the barrage node from a glossary definition ([#19](https://github.com/anthonygenovese/an-alq/issues/19)) ([391e1a3](https://github.com/anthonygenovese/an-alq/commit/391e1a3c3d70036ec23761a009bfbc99ab9add5b))
* **web:** add tiers page with lit nodes and next-node hint ([#22](https://github.com/anthonygenovese/an-alq/issues/22)) ([9caa98f](https://github.com/anthonygenovese/an-alq/commit/9caa98f7db4fb16ca29af9150c5efaeea7b6c565))

## [0.3.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.2.0...an-alq-v0.3.0) (2026-11-22)


### Features

* **sim:** add scenario file loader and example replay ([#15](https://github.com/anthonygenovese/an-alq/issues/15)) ([994bffa](https://github.com/anthonygenovese/an-alq/commit/994bffac0949879d4cdaf9baf3dde3e844e76bd0))

## [0.2.0](https://github.com/anthonygenovese/an-alq/compare/an-alq-v0.1.0...an-alq-v0.2.0) (2026-11-22)

### Features

- count only Nixle mail toward a receipt ([#7](https://github.com/anthonygenovese/an-alq/issues/7)) ([6202c80](https://github.com/anthonygenovese/an-alq/commit/6202c80a17c206b66a5f560428a36611097a0b5a))
- harden the MCP server and cover the trainer in CI ([#3](https://github.com/anthonygenovese/an-alq/issues/3)) ([4412778](https://github.com/anthonygenovese/an-alq/commit/44127787dc02179540d36fef0d0ba9aaf2f6134e))
- turn the repo into a pnpm workspace with a Next.js shell ([dcf75fb](https://github.com/anthonygenovese/an-alq/commit/dcf75fbb8064ea2504523300e5398ea82eade95c))
- turn the repo into a pnpm workspace with a Next.js shell ([930ff00](https://github.com/anthonygenovese/an-alq/commit/930ff00ea9bae43807d8fb66e3e4cdea84373ea6))

### Bug Fixes

- clear the osv-scanner findings in the pnpm lockfile ([97ee217](https://github.com/anthonygenovese/an-alq/commit/97ee217cb0463b32447c42ba9882343851d23254))
- **lint:** set tsconfigRootDir for ESLint 10 ([f2b7550](https://github.com/anthonygenovese/an-alq/commit/f2b75500a71f7a86608b12b649504d114d44bf8e))
- **lint:** set tsconfigRootDir for ESLint 10 (supersedes [#5](https://github.com/anthonygenovese/an-alq/issues/5)) ([56f7604](https://github.com/anthonygenovese/an-alq/commit/56f76047a5ae15e6011169d42947878167767533))
- **security:** resolve CodeQL alerts in relay Gmail parser and fingerprint ([#8](https://github.com/anthonygenovese/an-alq/issues/8)) ([4654185](https://github.com/anthonygenovese/an-alq/commit/4654185679f0cc51b21513162b98e186745221b9))

## 0.1.0 - 2026-11-21

### Features

- Read-only AN-ALQ MCP server. Streamable HTTP and stdio. Illustrative capability figures. Sample content store.
- Tier 1 range trainer and skill map. Nodes light from on-device evidence. T2 through T5 stay locked.
