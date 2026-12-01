(module
  (import "ic0" "stable64_write" (func $write (param i64 i64 i64)))
  (memory 1)
  ;; All other bytes in this size fixture are already zero.
  (func (export "canister_post_upgrade")
    (call $write (i64.const 75890687) (i64.const 0) (i64.const 1))))
