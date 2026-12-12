package main

import "testing"

func TestRevalidateImageNamespace(t *testing.T) {
	c := Components{
		"elasticsearch-operator": {Version: "v1", Image: "eck-operator"},
		"calico":                 {Version: "v1"},
		"flexvol":                {Version: "v1", Image: "calico/pod2daemon-flexvol"},
		"tigera-cni":             {Version: "v1"},
	}
	c.revalidate()

	want := map[string]string{
		"elasticsearch-operator": "tigera/eck-operator",
		"calico":                 "tigera/calico",
		"flexvol":                "calico/pod2daemon-flexvol",
		"tigera-cni":             "tigera/cni",
	}
	for name, image := range want {
		if got := c[name].Image; got != image {
			t.Errorf("%s: got image %q, want %q", name, got, image)
		}
	}
}
