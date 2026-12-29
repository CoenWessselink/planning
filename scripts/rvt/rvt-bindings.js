// rvt-rs, Copyright 2026 Griffin Long, Apache-2.0. See license.rvt.txt and notice.rvt.txt.
// Modified for CWS. Local worker interface only, no viewer, URL discovery or model logging.
self.CwsRvt = (() => {
    function c(e) {
        y === v.length && v.push(v.length + 1);
        let t = y;
        return y = v[t], v[t] = e, t;
    }
    function l(e) {
        let t = typeof e;
        if ("number" == t || "boolean" == t || null == e) return `${e}`;
        if ("string" == t) return `"${e}"`;
        if ("symbol" == t) {
            let t = e.description;
            return null == t ? "Symbol" : `Symbol(${t})`;
        }
        if ("function" == t) {
            let t = e.name;
            return "string" == typeof t && t.length > 0 ? `Function(${t})` : "Function";
        }
        if (Array.isArray(e)) {
            let t = e.length, n = "[";
            t > 0 && (n += l(e[0]));
            for (let r = 1; r < t; r++) n += ", " + l(e[r]);
            return n += "]";
        }
        let r, n = /\[object ([^\]]+)\]/.exec(toString.call(e));
        if (!(n && n.length > 1)) return toString.call(e);
        if (r = n[1], "Object" == r) try {
            return "Object(" + JSON.stringify(e) + ")";
        } catch {
            return "Object";
        }
        return e instanceof Error ? `${e.name}: ${e.message}\n${e.stack}` : r;
    }
    function u(e, t) {
        return e >>>= 0, h().subarray(+e, +e + t);
    }
    let d = null;
    function f() {
        return (null === d || !0 === d.buffer.detached || void 0 === d.buffer.detached && d.buffer !== O.memory.buffer) && (d = new DataView(O.memory.buffer)),
        d;
    }
    function p(e, t) {
        return function(e, t) {
            return (T += t) >= 2146435072 && (w = new TextDecoder("utf-8", {
                ignoreBOM: !0,
                fatal: !0
            }), w.decode(), T = t), w.decode(h().subarray(e, e + t));
        }(e >>>= 0, t);
    }
    let m = null;
    function h() {
        return (null === m || 0 === m.byteLength) && (m = new Uint8Array(O.memory.buffer)),
        m;
    }
    function g(e) {
        return v[e];
    }
    function _(e, t) {
        try {
            return e.apply(this, t);
        } catch (e) {
            O.__wbindgen_export3(c(e));
        }
    }
    let v = Array(1024).fill(void 0);
    v.push(void 0, null, !0, !1);
    let y = v.length;
    function b(e) {
        return null == e;
    }
    function S(e, t, n) {
        if (void 0 === n) {
            let n = E.encode(e), r = t(n.length, 1) >>> 0;
            return h().subarray(r, r + n.length).set(n), D = n.length, r;
        }
        let r = e.length, i = t(r, 1) >>> 0, a = h(), o = 0;
        for (;o < r; o++) {
            let t = e.charCodeAt(o);
            if (t > 127) break;
            a[i + o] = t;
        }
        if (o !== r) {
            0 !== o && (e = e.slice(o)), i = n(i, r, r = o + 3 * e.length, 1) >>> 0;
            let t = h().subarray(i + o, i + r);
            o += E.encodeInto(e, t).written, i = n(i, r, o, 1) >>> 0;
        }
        return D = o, i;
    }
    function C(e) {
        let t = g(e);
        return function(e) {
            e < 1028 || (v[e] = y, y = e);
        }(e), t;
    }
    let w = new TextDecoder("utf-8", {
        ignoreBOM: !0,
        fatal: !0
    });
    w.decode();
    let T = 0;
    const E = new TextEncoder;
    "encodeInto" in E || (E.encodeInto = function(e, t) {
        let n = E.encode(e);
        return t.set(n), {
            read: e.length,
            written: n.length
        };
    });
    let O, D = 0;
    return Object.freeze({
        init: async function(e) {
            if (void 0 !== O) return O;
            let t = {
                __proto__: null,
                "./rvt_bg.js": {
                    __proto__: null,
                    __wbg_Error_960c155d3d49e4c2: function(e, t) {
                        return c(Error(p(e, t)));
                    },
                    __wbg_Number_32bf70a599af1d4b: function(e) {
                        return Number(g(e));
                    },
                    __wbg_String_8564e559799eccda: function(e, t) {
                        let n = S(String(g(t)), O.__wbindgen_export, O.__wbindgen_export2), r = D;
                        f().setInt32(e + 4, r, !0), f().setInt32(e + 0, n, !0);
                    },
                    __wbg___wbindgen_bigint_get_as_i64_3d3aba5d616c6a51: function(e, t) {
                        let n = g(t), r = "bigint" == typeof n ? n : void 0;
                        f().setBigInt64(e + 8, b(r) ? BigInt(0) : r, !0), f().setInt32(e + 0, !b(r), !0);
                    },
                    __wbg___wbindgen_boolean_get_6ea149f0a8dcc5ff: function(e) {
                        let t = g(e), n = "boolean" == typeof t ? t : void 0;
                        return b(n) ? 16777215 : +!!n;
                    },
                    __wbg___wbindgen_debug_string_ab4b34d23d6778bd: function(e, t) {
                        let n = S(l(g(t)), O.__wbindgen_export, O.__wbindgen_export2), r = D;
                        f().setInt32(e + 4, r, !0), f().setInt32(e + 0, n, !0);
                    },
                    __wbg___wbindgen_in_a5d8b22e52b24dd1: function(e, t) {
                        return g(e) in g(t);
                    },
                    __wbg___wbindgen_is_bigint_ec25c7f91b4d9e93: function(e) {
                        return "bigint" == typeof g(e);
                    },
                    __wbg___wbindgen_is_function_3baa9db1a987f47d: function(e) {
                        return "function" == typeof g(e);
                    },
                    __wbg___wbindgen_is_null_52ff4ec04186736f: function(e) {
                        return null === g(e);
                    },
                    __wbg___wbindgen_is_object_63322ec0cd6ea4ef: function(e) {
                        let t = g(e);
                        return "object" == typeof t && !!t;
                    },
                    __wbg___wbindgen_is_string_6df3bf7ef1164ed3: function(e) {
                        return "string" == typeof g(e);
                    },
                    __wbg___wbindgen_is_undefined_29a43b4d42920abd: function(e) {
                        return void 0 === g(e);
                    },
                    __wbg___wbindgen_jsval_eq_d3465d8a07697228: function(e, t) {
                        return g(e) === g(t);
                    },
                    __wbg___wbindgen_jsval_loose_eq_cac3565e89b4134c: function(e, t) {
                        return g(e) == g(t);
                    },
                    __wbg___wbindgen_number_get_c7f42aed0525c451: function(e, t) {
                        let n = g(t), r = "number" == typeof n ? n : void 0;
                        f().setFloat64(e + 8, b(r) ? 0 : r, !0), f().setInt32(e + 0, !b(r), !0);
                    },
                    __wbg___wbindgen_string_get_7ed5322991caaec5: function(e, t) {
                        let n = g(t), r = "string" == typeof n ? n : void 0;
                        var i = b(r) ? 0 : S(r, O.__wbindgen_export, O.__wbindgen_export2), a = D;
                        f().setInt32(e + 4, a, !0), f().setInt32(e + 0, i, !0);
                    },
                    __wbg___wbindgen_throw_6b64449b9b9ed33c: function(e, t) {
                        throw Error(p(e, t));
                    },
                    __wbg_call_14b169f759b26747: function() {
                        return _(function(e, t) {
                            return c(g(e).call(g(t)));
                        }, arguments);
                    },
                    __wbg_call_86e39d65afc3d9db: function() {
                        return _(function(e, t, n, r, i) {
                            return c(g(e).call(g(t), g(n), g(r), g(i)));
                        }, arguments);
                    },
                    __wbg_done_9158f7cc8751ba32: function(e) {
                        return g(e).done;
                    },
                    __wbg_entries_e0b73aa8571ddb56: function(e) {
                        return c(Object.entries(g(e)));
                    },
                    __wbg_error_6d8e8d86e178b597: function(e, t) {},
                    __wbg_get_1affdbdd5573b16a: function() {
                        return _(function(e, t) {
                            return c(Reflect.get(g(e), g(t)));
                        }, arguments);
                    },
                    __wbg_get_8360291721e2339f: function(e, t) {
                        return c(g(e)[t >>> 0]);
                    },
                    __wbg_get_unchecked_17f53dad852b9588: function(e, t) {
                        return c(g(e)[t >>> 0]);
                    },
                    __wbg_get_with_ref_key_6412cf3094599694: function(e, t) {
                        return c(g(e)[g(t)]);
                    },
                    __wbg_instanceof_ArrayBuffer_7c8433c6ed14ffe3: function(e) {
                        let t;
                        try {
                            t = g(e) instanceof ArrayBuffer;
                        } catch {
                            t = !1;
                        }
                        return t;
                    },
                    __wbg_instanceof_Map_1b76fd4635be43eb: function(e) {
                        let t;
                        try {
                            t = g(e) instanceof Map;
                        } catch {
                            t = !1;
                        }
                        return t;
                    },
                    __wbg_instanceof_Uint8Array_152ba1f289edcf3f: function(e) {
                        let t;
                        try {
                            t = g(e) instanceof Uint8Array;
                        } catch {
                            t = !1;
                        }
                        return t;
                    },
                    __wbg_isArray_c3109d14ffc06469: function(e) {
                        return Array.isArray(g(e));
                    },
                    __wbg_isSafeInteger_4fc213d1989d6d2a: function(e) {
                        return Number.isSafeInteger(g(e));
                    },
                    __wbg_iterator_013bc09ec998c2a7: function() {
                        return c(Symbol.iterator);
                    },
                    __wbg_length_3d4ecd04bd8d22f1: function(e) {
                        return g(e).length;
                    },
                    __wbg_length_9f1775224cf1d815: function(e) {
                        return g(e).length;
                    },
                    __wbg_new_0c7403db6e782f19: function(e) {
                        return c(new Uint8Array(g(e)));
                    },
                    __wbg_new_34d45cc8e36aaead: function() {
                        return c(new Map);
                    },
                    __wbg_new_682678e2f47e32bc: function() {
                        return c([]);
                    },
                    __wbg_new_aa8d0fa9762c29bd: function() {
                        return c({});
                    },
                    __wbg_next_0340c4ae324393c3: function() {
                        return _(function(e) {
                            return c(g(e).next());
                        }, arguments);
                    },
                    __wbg_next_7646edaa39458ef7: function(e) {
                        return c(g(e).next);
                    },
                    __wbg_now_a9b7df1cbee90986: function() {
                        return Date.now();
                    },
                    __wbg_prototypesetcall_a6b02eb00b0f4ce2: function(e, t, n) {
                        Uint8Array.prototype.set.call(u(e, t), g(n));
                    },
                    __wbg_set_3bf1de9fab0cd644: function(e, t, n) {
                        g(e)[t >>> 0] = C(n);
                    },
                    __wbg_set_6be42768c690e380: function(e, t, n) {
                        g(e)[C(t)] = C(n);
                    },
                    __wbg_set_fde2cec06c23692b: function(e, t, n) {
                        return c(g(e).set(g(t), g(n)));
                    },
                    __wbg_value_ee3a06f4579184fa: function(e) {
                        return c(g(e).value);
                    },
                    __wbindgen_cast_0000000000000001: function(e) {
                        return c(e);
                    },
                    __wbindgen_cast_0000000000000002: function(e) {
                        return c(e);
                    },
                    __wbindgen_cast_0000000000000003: function(e, t) {
                        return c(p(e, t));
                    },
                    __wbindgen_cast_0000000000000004: function(e) {
                        return c(BigInt.asUintN(64, e));
                    },
                    __wbindgen_object_clone_ref: function(e) {
                        return c(g(e));
                    },
                    __wbindgen_object_drop_ref: function(e) {
                        C(e);
                    }
                }
            }, {instance: n, module: r} = await async function(e, t) {
                if ("function" == typeof Response && e instanceof Response) {
                    if ("function" == typeof WebAssembly.instantiateStreaming) try {
                        return await WebAssembly.instantiateStreaming(e, t);
                    } catch (t) {
                        if (!e.ok || !function(e) {
                            switch (e) {
                              case "basic":
                              case "cors":
                              case "default":
                                return !0;
                            }
                            return !1;
                        }(e.type) || "application/wasm" === e.headers.get("Content-Type")) throw t;
                        console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", t);
                    }
                    let r = await e.arrayBuffer();
                    return await WebAssembly.instantiate(r, t);
                }
                {
                    let n = await WebAssembly.instantiate(e, t);
                    return n instanceof WebAssembly.Instance ? {
                        instance: n,
                        module: e
                    } : n;
                }
            }(await e, t);
            return function(e) {
                return O = e.exports, d = null, m = null, O;
            }(n);
        },
        open: function(e, t, n, r) {
            try {
                let o = O.__wbindgen_add_to_stack_pointer(-16), s = function(e, t) {
                    let n = t(+e.length, 1) >>> 0;
                    return h().set(e, +n), D = e.length, n;
                }(e, O.__wbindgen_export), l = D, u = S(t, O.__wbindgen_export, O.__wbindgen_export2), d = D;
                O.openRvtBytesWithDiagnosticsModeAndOpenLimits(o, s, l, u, d, c(n), b(r) ? 0 : c(r));
                var i = f().getInt32(o + 0, !0), a = f().getInt32(o + 4, !0);
                if (f().getInt32(o + 8, !0)) throw C(a);
                return C(i);
            } finally {
                O.__wbindgen_add_to_stack_pointer(16);
            }
        },
        glb: function(e) {
            try {
                let a = O.__wbindgen_add_to_stack_pointer(-16);
                O.modelToGlb(a, c(e));
                var t = f().getInt32(a + 0, !0), n = f().getInt32(a + 4, !0), r = f().getInt32(a + 8, !0);
                if (f().getInt32(a + 12, !0)) throw C(r);
                var i = u(t, n).slice();
                return O.__wbindgen_export4(t, +n, 1), i;
            } finally {
                O.__wbindgen_add_to_stack_pointer(16);
            }
        }
    });
})();
