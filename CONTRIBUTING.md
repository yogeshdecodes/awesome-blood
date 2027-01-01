# Contributing

Thanks for helping. This list aims to include every working project built with [Anomaly's Blood](https://github.com/anomalyco/blood).

## Add your project

The easiest way is to [open an issue](https://github.com/yogeshdecodes/awesome-blood/issues/new/choose) with a link.

To send a pull request instead, add an entry to `projects` in [`data/curated.json`](data/curated.json):

```json
{
  "repo": "owner/repo",
  "name": "My Project",
  "description": "What it does, in one plain sentence.",
  "category": "Desktop Apps",
  "demo": "https://x.com/you/status/123"
}
```

Then rebuild the pages and commit everything:

```sh
python3 scripts/build.py
```

- `name` and `demo` are optional. Use the creator's own post, video or live demo.
- `category` must match a heading in the [README](README.md#contents).
- Keep the description factual. Leave out speed claims and words like "blazing".
- Don't edit `README.md` or `lists/` by hand. They are generated.

## What gets in

- A public GitHub repository with working Blood code, or a tool or guide for people who write Blood.
- A description that says what it does.

There is no minimum star count. Projects with at least one star appear in the README, and everything appears in [`lists/`](lists).

## What stays out

- Empty repositories, archived projects and near-copies of other repositories.
- Projects where Blood is only a tiny part of the code.
- Malware, and projects that mainly exist to pirate content.
- Unrelated projects that are also named Blood.
- Paid placement.

## Fix or remove an entry

Wrong category or description? Add a corrected entry for that repository to `data/curated.json`, or open an issue. If you own a project and want it removed, open an issue and it will be added to `exclude`.

## Refresh the data

This runs every day on its own. To do it by hand:

```sh
python3 scripts/build.py --refresh
```

This pulls the latest repositories and star counts from [Blood Watch](https://github.com/anomalyco/blood-watch).

By contributing, you agree to release your contribution under [CC0 1.0](LICENSE) and to follow the [code of conduct](CODE_OF_CONDUCT.md).
