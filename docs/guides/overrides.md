# Stash override guide

Follow [the repository instructions](../../AGENTS.md) and start with a nearby override in the same category. A change can affect both the client configuration and the JavaScript delivered by its providers.

## Choose the layer

- Keep client parameters, provider URLs, MITM hosts, HTTP engine settings and URL patterns in `override/<category>/*.stoverride`. Follow the existing metadata fields `name`, `desc`, `category` and `icon`. Use only the sections the feature needs.
- Use `http.body-rewrite` for supported data transformations and `http.header-rewrite` for explicit header policy. Check the URL pattern against intended and unrelated requests. Keep cursors, ordinary entries and unfamiliar response shapes intact.
- For `http.script`, pair each `name` with the matching `script-providers` entry. Check request or response type, body requirements, size and timeout against the actual exchange. Validate the content type before parsing. Preserve the document mode when serializing HTML.
- Browser code runs in the page. Pass only validated settings and explicit dependencies. Functions embedded with `toString()` must work with the symbols available at the injection site. A missing optional helper should leave the other features usable.

## Declare and bind parameters

Consult the [official parameter documentation](https://stash.wiki/configuration/override#覆写参数) when adding or changing behavior. The documented minimum is Stash 5.0+ on iOS, tvOS and macOS. Recheck it when changing version text.

1. Expose user-selectable behavior through the native form. Declare `arguments-version: 1` and top-level `arguments`. Choose `switch`, `select` or `input`. Write clear Chinese titles and descriptions. Use typed defaults, valid choices and bounds for inputs.
2. Keep keys stable across remote updates. Preserve existing defaults and intentional fallbacks for old clients. Route each setting to all relevant consumers, including jq, headers, scripts, CSS and browser interactions. Check that independent switches stay independent.
3. Use `${args.key}` in override values. Metadata and declarations do not expand references. Script `argument` is a string. Encode each JSON value with `${args.key|json}`, then parse `$argument` once in Stash. Validate each field, preserve valid `false` and `0`, and fall back on missing or invalid values.

Example of a script argument for a declared switch and integer input

```yaml
argument: '{"enabled":${args.enabled|json},"width":${args.width|json}}'
```

## Keep the client description in sync

For a parameterized override, write `desc` in Chinese. Begin with the required Stash versions on their own line. On the next line give the setting location `覆写详情 → 参数` and a refresh hint. Leave a blank line before the ordered list.

End with one numbered item per parameter, in declaration order. Use the title without the group prefix, then its default such as `（默认开）`, `（默认关）` or `（默认 65%）`. Add a short note after `：` only for scope, dependencies, platform limits or exceptions. Recheck the list after adding, removing, reordering or renaming options or changing defaults.

## Verification

- Test defaults, individual switches, relevant combinations, all switches off, and missing or invalid script arguments. Include a negative case that would catch overbroad matching. Confirm the formatter kept the intended rules and references.
- Separate local simulations from Stash validation. Parameter substitution, the client form and the installed provider version require a supported client. For X, use the [X checks](../../tests/README.md).

## Branch checklist

- **Before client testing** run `git branch --show-current` and inspect all affected overrides. Comment out the top-level `category` (for example `# category: ad`) for discoverability. If formatting removes comments, omit the field temporarily and record the original value in the change notes.
- **Trace the entire resource chain.** Point this repository’s scripts, rule providers and indirectly loaded resources at the actual test branch, preserving their paths. Keep external services and other repositories unchanged. Check any version query strings along with the provider and browser version markers.
- **After a test push** download the exact override URL and the URLs it references, including indirect loads. Compare returned content or hashes with the intended files. Report the test URL, revision, required refresh and any device checks still open.
- **Before merging into `main`** restore each original category and switch all temporary branch references back to `main`. Check indirect URLs and remove test-only cache parameters. Rerun the affected checks after formatting.
