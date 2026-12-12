# History investigation, 12 December 2026

These are feasibility observations for the [launch design](B2Z_HISTORY.md).
No journal is installed. The two traces have different trust boundaries.

## Coverage and replay

At 16:31:23.148 UTC the existing mainnet verifier authenticated European
Rules20 head 29365 on s5ir5-gqaaa-aaaas-amyna-cai at publication root
`0163c22f5dcf89b791f275fdafbfc04aca01c2a84f250898b5b7c1ab15827f32`.
The retained chain supplied 29350–29365 with state, events and scores.
29349 required snapshot resync. From 29350, all 15 no-input successors
reproduced exact outputs and manifests using authenticated elapsed facts.
The source cursor stayed at 40647923. This proves a short interval only.
The 16-segment and 8 MiB retention limits can displace data as heads advance.
Frontend version leases do not extend historical coverage.

Sandboxed Chromium 153.0.8010.12 replayed these 15 successors in 7.10 s
including output checks, excluding fetch and certificate verification.
Node verified the certificate separately at capture time. The offline
measurement bundle supplied synchronous SHA-256 via a test adapter to satisfy
a Node import and checked artifact hashes with Web Crypto. The installed
dependency was unchanged. The first step took 1.32 s on a contended host.
Even a linear projection at 2.11 segments/s gives about 409 s to replay
864 one-tick segments at a nominal 0.01 ticks/s. This illustrates seek risk,
not a performance guarantee. Measure populated seeks before choosing cadence.
Individual gzip states averaged 10,985 bytes. Fifteen canonical seal, elapsed
and empty-input records together took 15,120 bytes or 1,961 gzip bytes.

Disposable Rules21 match 17 at B2Z source
`6463893b865e61d10c69ed0ae9372218cc56636e` supplied 105 consecutive
successors from head 9. Offline JS replay agreed with all 105 saved manifest
commitments. The 136 valueless payments at blocks 16–151 occupied 78 segments.
Using receipt row digests, testing possible contiguous splits within each
small batch reproduced each anchor uniquely. Five segments needed two
windows, for 83 in total. This checks window grouping given the digests.
It does not establish raw Index reconstruction from Ledger data alone.

## Payload comparison

Sizes in bytes exclude common absolute bases, indexes, framing, hashes,
exception payloads, snapshots and the independently available account stream.

| Trace | Cursor pairs | Account count pairs | Logical runs | Timestamp deltas | Delta of delta |
| --- | ---: | ---: | ---: | ---: | ---: |
| 15 European successors | 0 | 0 | 2 | 90 | 67 |
| 105 match successors | 166 | 166 | 2 | 630 | 488 |
| Same match with synthetic 100,000-fold position gaps | 332 | 166 | 2 | 630 | 488 |

Encode one shortest unsigned base-128 pair per window. Measure segment
deltas from the previous window, starting at the base segment. Use either
the change in exclusive position or the number of account rows consumed.
For the gap sensitivity test map each position boundary x to
5 + 100000 × (x − 5), retaining the original row counts. Encode runs of
(logical length) as count then length. Encode timestamp second differences
using ZigZag from an initial delta of zero. Decode and compare every window
end, segment, logical time, cursor and nanosecond. Synthetic edge cases
included a zero-length checkpoint, 257 rows in two windows and u64 maximum
elapsed time. These are samples, not launch conformance.

For N ordered rows and S segments, log₂ binomial(N+S−1,N) gives 232.65
bits for the match under uniform weak partitions. Given K=78 nonempty
segments the bound is log₂[binomial(S,K) × binomial(N−1,K−1)] or 212.07
bits. Neither includes internal cuts, source retrieval or time. There are
N−K possible internal cuts before window constraints. Run counts on identical
pairs raised 166 to 189 bytes. Account ordinals save space for widely spaced
positions only if the ordered account stream remains available. Test the
simpler pairs first. Time dominates the 656-byte match payload.

In an offline Python 3.11 round trip, median process time over seven groups
of 200 iterations was 350/203 µs per match encode/decode for cursor pairs
and 376/228 µs for counts with an in-memory position iterator. These timings
exclude authentication and kernel execution.

## Marginal stable write

On disposable PocketIC 16.1.0 client with an application subnet, pre-grow
one 64 KiB page. Compare four alternating empty and single stable64_write
updates per size with identical replies. Subtract empty instruction counter
and balance deltas. Read back the exact count of filled bytes.

| Bytes | Incremental instructions | Incremental local cycles |
| ---: | ---: | ---: |
| 656 | 240,676 | 160,686 |
| 4,096 | 244,116 | 164,126 |
| 65,536 | 385,556 | 305,566 |

The stable-write probe used constant bytes at offset zero. Repeats overwrite
the same range to isolate cost. These numbers exclude growth, encoding,
certification, real persistence integration and storage rent. They support
measuring batched appends within existing commits before considering any
deployment. They cannot price mainnet operation.

## Evidence duplication

In the match's 26 combat records, state hex occupied 2,254,816 bytes and
event hex 5,266,734 of 8,128,617 uncompressed JSONL bytes. Both fields matched
the corresponding replayed artifact hashes in all 26 records. That measures
derivable content within this sample, not reclaimable disk space. Preserve
the originals and proof chains. No pre-launch completeness claim or deletion
follows.
