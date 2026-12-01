package main

import "testing"

func TestLegacyReleasesDropsDesktopVersions(t *testing.T) {
	kept := legacyReleases([]githubRelease{
		{TagName: "v4.0.0"},
		{TagName: "v3.1.0"},
		{TagName: "v10.2.1"},
		{TagName: "v3.0.0"},
	})
	if len(kept) != 2 || kept[0].TagName != "v3.1.0" || kept[1].TagName != "v3.0.0" {
		t.Fatalf("unexpected releases: %+v", kept)
	}
}
