(module
  (import "ic0" "stable64_grow" (func $grow (param i64) (result i64)))
  (import "ic0" "stable64_write" (func $write (param i64 i64 i64)))
  (memory 1)
  ;; Allocate the observed 1,158 pages during the legacy upgrade hook.
  ;; The isolated fixture uses a one-byte sentinel and no production state.
  (data (i32.const 0) "\7f")
  (func (export "canister_pre_upgrade")
    (drop (call $grow (i64.const 1158)))
    (call $write (i64.const 75890687) (i64.const 0) (i64.const 1))))
