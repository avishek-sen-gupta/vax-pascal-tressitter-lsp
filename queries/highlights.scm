; Literals
(integer_literal) @number
(real_literal) @number.float
(string_literal) @string
(nil_literal) @constant.builtin

; Comments
(comment) @comment

; Program/Module names
(program name: (identifier) @function)
(module name: (identifier) @function)

; Routine names
(procedure_heading name: (identifier) @function)
(function_heading name: (identifier) @function)
(procedure_call name: (identifier) @function.call)
(function_call name: (identifier) @function.call)

; Type identifiers
(type_identifier (identifier) @type)

; Field access
(field_access field: (identifier) @property)

; Attribute names
(attribute (identifier) @attribute)

; Labels
(label (integer_literal) @label)
(label (identifier) @label)

; Parameter declarations
(value_parameter (identifier) @variable.parameter)
(variable_parameter (identifier) @variable.parameter)

; Variable declarations
(var_declaration (identifier) @variable)

; Constant definitions
(const_definition (identifier) @constant)

; Type definitions
(type_definition (identifier) @type.definition)

; Operators
[
  ":="
  "+"
  "-"
  "*"
  "/"
  "**"
  "="
  "<>"
  "<"
  "<="
  ">"
  ">="
  ".."
  "^"
  "::"
] @operator

; Mechanism specifiers
(mechanism_specifier) @keyword.directive

; Delimiters
[
  ";"
  ","
  "."
  ":"
] @punctuation.delimiter

; Brackets
[
  "("
  ")"
  "["
  "]"
] @punctuation.bracket

; General identifiers (fallback)
(identifier) @variable
