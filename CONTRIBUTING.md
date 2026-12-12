# Contributing

Thank you for helping keep these tables right. Most contributions here are corrections to the data, and the most
useful report is a short one with the SIRUTA code.

## Report a wrong code, name, pair or figure

Open an issue with the [Data error](https://github.com/alexaac/romania-uat/issues/new?template=data-error.yml) form,
or write to alexa@maptheclouds.com. Please include:

- the SIRUTA code of each unit involved, written as text (for a neighbor pair, both codes), for example `54975`;
- the file and the column, for example `adjacency.csv`, `border_km`;
- what the file says and what you expected;
- your source: an official document, the ANCPI or INS page, or a link to the OpenStreetMap object.

I check every report against the official source. When the error is in the source itself (ANCPI, INS or
OpenStreetMap), I document it in [SIRUTA pitfalls](docs/SIRUTA-PITFALLS.md) and report it to the publisher where I
can; an official value is never changed silently. Confirmed corrections go into the next edition and are listed in
the [changelog](CHANGELOG.md).

## Why the data files are not edited by hand

Every file in `data/` is built by the [pipeline](pipeline/) and listed with its SHA-256 in `metadata.json`. A hand
edit would break the checksums and would be lost at the next rebuild, so a data fix goes into the pipeline or its
reference files (`pipeline/reference/`), never into a CSV directly. Please send data corrections as issues rather than
pull requests.

## Code and documentation

Small pull requests to the code (`pipeline/`, `examples/`, `app/`) and to the documentation are welcome. For anything
larger than a fix, open an issue first so we can agree on the approach. Contributions are accepted under the
Apache-2.0 license of the repository (section 5 of the [license](LICENSE)).

Before opening a pull request, run:

    python3 pipeline/scripts/verify_checksums.py
    python3 scripts/check_stac.py
    python3 app/tests/check_data.py
    node app/tests/normalize.mjs
    python3 app/tests/check_ring.py
    node app/tests/ring.test.mjs

Keep codes as text, keep the app usable with the keyboard and a screen reader (WCAG 2.2 AA), and write in American
English.

## Questions

For a question about the data or how to use it, open an issue with the
[Question](https://github.com/alexaac/romania-uat/issues/new?template=question.yml) form.
