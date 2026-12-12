; Rules added for C++ syntax not covered by nvim-treesitter's locals query.
; These definition captures join the scopes and references from the base C/C++
; queries; the renamer applies its own safety checks before changing a name.

(for_range_loop) @local.scope

; The initializer and condition bindings end with the switch statement.
(switch_statement) @local.scope

(variadic_parameter_declaration
  declarator: (variadic_declarator
    (identifier) @local.definition.parameter))

(optional_parameter_declaration
  declarator: (identifier) @local.definition.parameter)

(structured_binding_declarator
  (identifier) @local.definition.var)

(lambda_capture_initializer
  left: (identifier) @local.definition.var)

(for_range_loop
  declarator: (identifier) @local.definition.var)

(for_range_loop
  declarator: (reference_declarator
    (identifier) @local.definition.var))
