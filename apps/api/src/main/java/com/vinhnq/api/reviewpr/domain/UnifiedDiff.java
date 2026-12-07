package com.vinhnq.api.reviewpr.domain;

import java.util.ArrayList;
import java.util.List;

/**
 * Line diff of two small files (LCS: fine for the few hundred lines of an exercise) shown as hunks with
 * {@value #CONTEXT} unchanged lines around each change, like {@code git diff}. A new file is all additions.
 */
public final class UnifiedDiff {

	static final int CONTEXT = 3;

	private UnifiedDiff() {
	}

	public static List<DiffLine> of(List<String> before, List<String> after) {
		List<DiffLine> all = full(before, after);
		boolean[] keep = new boolean[all.size()];
		for (int i = 0; i < all.size(); i++) {
			if (all.get(i).kind() != DiffLine.Kind.CONTEXT) {
				for (int j = Math.max(0, i - CONTEXT); j <= Math.min(all.size() - 1, i + CONTEXT); j++) {
					keep[j] = true;
				}
			}
		}
		List<DiffLine> out = new ArrayList<>();
		int skipped = 0;
		for (int i = 0; i < all.size(); i++) {
			if (keep[i]) {
				if (skipped > 0) {
					out.add(DiffLine.gap(skipped));
					skipped = 0;
				}
				out.add(all.get(i));
			}
			else {
				skipped++;
			}
		}
		if (skipped > 0) {
			out.add(DiffLine.gap(skipped));
		}
		return List.copyOf(out);
	}

	/** Every line of both files in diff order; inside one change deletions come before additions, as git prints. */
	static List<DiffLine> full(List<String> a, List<String> b) {
		int n = a.size();
		int m = b.size();
		int[][] lcs = new int[n + 1][m + 1];
		for (int i = n - 1; i >= 0; i--) {
			for (int j = m - 1; j >= 0; j--) {
				lcs[i][j] = a.get(i).equals(b.get(j)) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
			}
		}
		List<DiffLine> out = new ArrayList<>();
		List<DiffLine> adds = new ArrayList<>();
		int i = 0;
		int j = 0;
		while (i < n || j < m) {
			if (i < n && j < m && a.get(i).equals(b.get(j))) {
				out.addAll(adds);
				adds.clear();
				out.add(DiffLine.context(i + 1, j + 1, b.get(j)));
				i++;
				j++;
			}
			else if (i < n && (j == m || lcs[i + 1][j] >= lcs[i][j + 1])) {
				out.add(DiffLine.del(i + 1, a.get(i)));
				i++;
			}
			else {
				adds.add(DiffLine.add(j + 1, b.get(j)));
				j++;
			}
		}
		out.addAll(adds);
		return out;
	}

}
