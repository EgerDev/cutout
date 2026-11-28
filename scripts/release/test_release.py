#!/usr/bin/env python3
"""Offline checks for the image licence labels and the base-image source selection."""
import unittest
from unittest import mock

import base_source
from verify_image import check_scope

DIGEST = "ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1"
PROVENANCE = {"buildDefinition": {"resolvedDependencies": [
    {"uri": "pkg:docker/docker/dockerfile@1?digest=sha256:" + "e" * 64, "digest": {"sha256": "e" * 64}},
    {"uri": f"pkg:docker/node@24-alpine?digest=sha256:{DIGEST}&platform=linux%2Farm64", "digest": {"sha256": DIGEST}},
]}}
LABELS = {
    "org.opencontainers.image.version": "0.1.0",
    "org.opencontainers.image.base.name": "docker.io/library/node:24-alpine",
    "org.opencontainers.image.base.digest": "sha256:" + DIGEST,
    "io.cutout.application.licenses": "MIT",
    "io.cutout.base-image-source":
        "cutout-0.1.0-base-image-source.tar",
}


def package(name, licence, origin=None, version="1.0-r0"):
    return {"name": name, "version": version, "origin": origin or name, "commit": "c" * 40, "license": licence}


class Labels(unittest.TestCase):
    def test_scoped_labels_pass(self):
        check_scope(LABELS, PROVENANCE)

    def test_rejects_failures(self):
        cases = {
            "whole-image licence": {"org.opencontainers.image.licenses": "MIT"},
            "missing app licence": {"io.cutout.application.licenses": None},
            "base digest drift": {"org.opencontainers.image.base.digest": "sha256:" + "0" * 64},
            "base name drift": {"org.opencontainers.image.base.name": "docker.io/library/node:26-alpine"},
            "missing source link": {"io.cutout.base-image-source": None},
        }
        for case, change in cases.items():
            labels = {k: v for k, v in {**LABELS, **change}.items() if v is not None}
            with self.subTest(case), self.assertRaises(ValueError):
                check_scope(labels, PROVENANCE)


class Selection(unittest.TestCase):
    def test_only_wholly_permissive_licences_skip_source(self):
        permissive = lambda expression: base_source.licence_ids(expression) <= base_source.PERMISSIVE
        self.assertTrue(permissive("MIT AND BSD-2-Clause"))
        self.assertTrue(permissive("(MIT OR Apache-2.0)"))
        for expression in ("GPL-2.0-only", "MIT AND BSD-2-Clause AND GPL-2.0-or-later", "MPL-2.0 AND MIT",
                           "LicenseRef-unknown", "GPL-3.0-or-later WITH GCC-exception-3.1"):
            self.assertFalse(permissive(expression), expression)

    def test_permissive_image_needs_no_download(self):
        platform = {"packages": [package("alpine-release", "MIT", version="3.24.2-r0"), package("zlib", "Zlib")],
                    "spdx": {("alpine-release", "3.24.2-r0"), ("zlib", "1.0-r0")}}
        with mock.patch.object(base_source, "fetch", side_effect=AssertionError("network")):
            branch, manifest, files = base_source.collect({"amd64": platform, "arm64": platform}, None)
        self.assertEqual((branch, files), ("v3.24", {}))
        self.assertFalse(any(entry["bundled"] for entry in manifest))

    def test_inconsistent_inventories_fail(self):
        base = [package("alpine-release", "MIT", version="3.24.2-r0")]
        other = base + [package("busybox", "GPL-2.0-only")]
        with self.assertRaisesRegex(ValueError, "same Alpine packages"):
            base_source.collect({"amd64": {"packages": base, "spdx": None},
                                 "arm64": {"packages": other, "spdx": None}}, None)
        with self.assertRaisesRegex(ValueError, "SPDX"):
            base_source.collect({"amd64": {"packages": base, "spdx": set()}}, None)

    def test_recipe_must_match_installed_version(self):
        recipe = 'pkgname=busybox\npkgver=1.37.0\npkgrel=31\nsha512sums="\n' + "a" * 128 + "  busybox.tar.bz2\n\"\n"
        self.assertEqual(base_source.recipe_checksums(recipe, "busybox", "1.37.0-r31"),
                         {"busybox.tar.bz2": "a" * 128})
        with self.assertRaises(ValueError):
            base_source.recipe_checksums(recipe, "busybox", "1.37.0-r30")
        with self.assertRaises(ValueError):
            base_source.recipe_checksums(recipe.replace("pkgver=1.37.0", "pkgver=$_v"), "busybox", "1.37.0-r31")
        with self.assertRaises(ValueError):
            base_source.recipe_checksums(recipe.replace("busybox.tar.bz2", "../x"), "busybox", "1.37.0-r31")


if __name__ == "__main__":
    unittest.main()
