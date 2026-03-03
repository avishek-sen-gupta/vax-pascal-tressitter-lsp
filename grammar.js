/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// Helper for case-insensitive keywords
function ci(word) {
  return new RegExp(
    word
      .split('')
      .map(c => {
        if (/[a-zA-Z]/.test(c)) {
          return `[${c.toLowerCase()}${c.toUpperCase()}]`;
        }
        return c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('')
  );
}

// Comma-separated list helper
function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)));
}

function commaSep(rule) {
  return optional(commaSep1(rule));
}

// Semicolon-separated list helper
function semiSep1(rule) {
  return seq(rule, repeat(seq(';', rule)));
}

module.exports = grammar({
  name: 'vax_pascal',

  extras: $ => [
    /\s/,
    $.comment,
  ],

  word: $ => $.identifier,

  conflicts: $ => [
    // type_identifier vs variable_access vs function_call (all start with identifier)
    [$.type_identifier, $.variable_access],
    [$.type_identifier, $.function_call],
    // enumeration_type (ident) vs variable_access/expression in parens
    [$.enumeration_type, $.variable_access],
    // statement_sequence trailing semicolons
    [$.statement_sequence],
    // variant_part ambiguity with optional OTHERWISE
    [$.variant_part],
    // index_type_spec vs variable_access in conformant arrays
    [$.index_type_spec, $.variable_access],
    // const/type/var sections: [attr] could start new definition or be outside section
    [$.const_declaration_section],
    [$.type_declaration_section],
    [$.var_declaration_section],
  ],

  externals: $ => [],

  rules: {
    // ==================== Top Level ====================
    source_file: $ => repeat1(choice(
      $.compilation_unit,
      $.directive,
    )),

    compilation_unit: $ => choice(
      $.program,
      $.module,
    ),

    // ==================== Program ====================
    program: $ => seq(
      optional($.attribute_list),
      ci('PROGRAM'),
      field('name', $.identifier),
      optional(seq('(', commaSep1($.identifier), ')')),
      ';',
      $.block,
      '.',
    ),

    // ==================== Module ====================
    module: $ => seq(
      optional($.attribute_list),
      ci('MODULE'),
      field('name', $.identifier),
      optional(seq('(', commaSep1($.identifier), ')')),
      ';',
      repeat($.declaration_section),
      optional($.to_begin_do),
      optional($.to_end_do),
      ci('END'),
      '.',
    ),

    to_begin_do: $ => seq(
      ci('TO'), ci('BEGIN'), ci('DO'),
      $.statement_sequence,
    ),

    to_end_do: $ => seq(
      ci('TO'), ci('END'), ci('DO'),
      $.statement_sequence,
    ),

    // ==================== Block ====================
    block: $ => seq(
      repeat($.declaration_section),
      $.compound_statement,
    ),

    // ==================== Declaration Sections ====================
    declaration_section: $ => choice(
      $.label_declaration_section,
      $.const_declaration_section,
      $.type_declaration_section,
      $.var_declaration_section,
      $.value_declaration_section,
      $.routine_declaration,
    ),

    label_declaration_section: $ => seq(
      ci('LABEL'),
      commaSep1($.label),
      ';',
    ),

    label: $ => choice($.integer_literal, $.identifier),

    const_declaration_section: $ => seq(
      ci('CONST'),
      repeat1($.const_definition),
    ),

    const_definition: $ => seq(
      optional($.attribute_list),
      $.identifier,
      choice(
        // typed constant
        seq(':', $.type, '=', $.expression),
        // untyped constant
        seq('=', $.expression),
      ),
      ';',
    ),

    type_declaration_section: $ => seq(
      ci('TYPE'),
      repeat1($.type_definition),
    ),

    type_definition: $ => seq(
      optional($.attribute_list),
      $.identifier,
      optional($.formal_discriminant_part),
      '=',
      $.type,
      ';',
    ),

    formal_discriminant_part: $ => seq(
      '(',
      commaSep1($.discriminant_spec),
      ')',
    ),

    discriminant_spec: $ => seq(
      commaSep1($.identifier),
      ':',
      $.type_identifier,
    ),

    var_declaration_section: $ => seq(
      ci('VAR'),
      repeat1($.var_declaration),
    ),

    var_declaration: $ => seq(
      optional($.attribute_list),
      commaSep1($.identifier),
      ':',
      $.type,
      ';',
    ),

    value_declaration_section: $ => seq(
      ci('VALUE'),
      repeat1($.value_initialization),
    ),

    value_initialization: $ => seq(
      $.identifier,
      ':=',
      $.expression,
      ';',
    ),

    // ==================== Types ====================
    type: $ => choice(
      $.type_identifier,
      $.enumeration_type,
      $.subrange_type,
      $.pointer_type,
      $.array_type,
      $.record_type,
      $.set_type,
      $.file_type,
      $.varying_type,
      $.string_type,
      $.packed_type,
      $.discriminated_schema,
    ),

    type_identifier: $ => $.identifier,

    packed_type: $ => seq(
      ci('PACKED'),
      choice(
        $.array_type,
        $.record_type,
        $.set_type,
        $.file_type,
      ),
    ),

    enumeration_type: $ => seq(
      '(',
      commaSep1($.identifier),
      ')',
    ),

    subrange_type: $ => prec(2, seq(
      $.expression,
      '..',
      $.expression,
    )),

    pointer_type: $ => seq(
      '^',
      $.type_identifier,
    ),

    array_type: $ => seq(
      ci('ARRAY'),
      '[',
      commaSep1($.index_type),
      ']',
      ci('OF'),
      $.type,
    ),

    index_type: $ => $.type,

    record_type: $ => seq(
      ci('RECORD'),
      optional($.field_list),
      ci('END'),
    ),

    field_list: $ => seq(
      choice(
        seq(
          semiSep1(choice($.field_declaration, $.variant_part)),
        ),
      ),
      optional(';'),
    ),

    field_declaration: $ => seq(
      optional($.attribute_list),
      commaSep1($.identifier),
      ':',
      $.type,
    ),

    variant_part: $ => seq(
      ci('CASE'),
      optional(seq($.identifier, ':')),
      $.type_identifier,
      ci('OF'),
      semiSep1($.variant),
      optional(seq(';', ci('OTHERWISE'), optional(seq('(', optional($.field_list), ')')))),
    ),

    variant: $ => seq(
      commaSep1($.expression),
      ':',
      '(',
      optional($.field_list),
      ')',
    ),

    set_type: $ => seq(
      ci('SET'),
      ci('OF'),
      $.type,
    ),

    file_type: $ => seq(
      ci('FILE'),
      ci('OF'),
      $.type,
    ),

    varying_type: $ => seq(
      ci('VARYING'),
      '[',
      $.expression,
      ']',
      ci('OF'),
      ci('CHAR'),
    ),

    string_type: $ => seq(
      ci('STRING'),
      optional(seq('(', $.expression, ')')),
    ),

    discriminated_schema: $ => prec(1, seq(
      $.type_identifier,
      '(',
      commaSep1($.expression),
      ')',
    )),

    // ==================== Routine Declarations ====================
    routine_declaration: $ => seq(
      optional($.attribute_list),
      choice($.procedure_declaration, $.function_declaration),
    ),

    procedure_declaration: $ => seq(
      $.procedure_heading,
      ';',
      $.routine_body,
      ';',
    ),

    function_declaration: $ => seq(
      $.function_heading,
      ';',
      $.routine_body,
      ';',
    ),

    procedure_heading: $ => seq(
      ci('PROCEDURE'),
      field('name', $.identifier),
      optional($.formal_parameter_list),
    ),

    function_heading: $ => seq(
      ci('FUNCTION'),
      field('name', $.identifier),
      optional($.formal_parameter_list),
      optional(seq(':', $.type_identifier)),
    ),

    formal_parameter_list: $ => seq(
      '(',
      semiSep1($.formal_parameter),
      ')',
    ),

    formal_parameter: $ => choice(
      $.value_parameter,
      $.variable_parameter,
      $.routine_parameter,
    ),

    value_parameter: $ => seq(
      optional($.mechanism_specifier),
      commaSep1($.identifier),
      ':',
      $.parameter_type,
      optional(seq(':=', $.expression)),
    ),

    variable_parameter: $ => seq(
      ci('VAR'),
      optional($.mechanism_specifier),
      commaSep1($.identifier),
      ':',
      $.parameter_type,
    ),

    routine_parameter: $ => choice(
      seq(
        ci('PROCEDURE'),
        $.identifier,
        optional($.formal_parameter_list),
      ),
      seq(
        ci('FUNCTION'),
        $.identifier,
        optional($.formal_parameter_list),
        optional(seq(':', $.type_identifier)),
      ),
    ),

    parameter_type: $ => choice(
      $.type,
      $.conformant_array_schema,
    ),

    conformant_array_schema: $ => seq(
      optional(ci('PACKED')),
      ci('ARRAY'),
      '[',
      semiSep1($.index_type_spec),
      ']',
      ci('OF'),
      choice($.type, $.conformant_array_schema),
    ),

    index_type_spec: $ => seq(
      $.identifier,
      '..',
      $.identifier,
      ':',
      $.type_identifier,
    ),

    mechanism_specifier: $ => choice(
      ci('%REF'),
      ci('%IMMED'),
      ci('%DESCR'),
      ci('%STDESCR'),
    ),

    routine_body: $ => choice(
      $.block,
      ci('EXTERN'),
      ci('EXTERNAL'),
      ci('FORWARD'),
      ci('FORTRAN'),
    ),

    // ==================== Statements ====================
    statement: $ => choice(
      seq($.label, ':', optional($._statement_body)),
      $._statement_body,
    ),


    _statement_body: $ => choice(
      $.assignment_statement,
      $.procedure_call,
      $.compound_statement,
      $.if_statement,
      $.case_statement,
      $.while_statement,
      $.repeat_statement,
      $.for_statement,
      $.with_statement,
      $.goto_statement,
    ),

    statement_sequence: $ => seq(
      $.statement,
      repeat(seq(';', optional($.statement))),
    ),

    assignment_statement: $ => seq(
      $.variable_access,
      ':=',
      $.expression,
    ),

    procedure_call: $ => prec.dynamic(1, seq(
      field('name', $.identifier),
      optional($.actual_parameter_list),
    )),

    actual_parameter_list: $ => seq(
      '(',
      commaSep1($.actual_parameter),
      ')',
    ),

    actual_parameter: $ => seq(
      optional($.mechanism_specifier),
      $.expression,
    ),

    compound_statement: $ => seq(
      ci('BEGIN'),
      optional($.statement_sequence),
      ci('END'),
    ),

    if_statement: $ => prec.right(seq(
      ci('IF'),
      field('condition', $.expression),
      ci('THEN'),
      field('consequence', $.statement),
      optional(seq(
        ci('ELSE'),
        field('alternative', $.statement),
      )),
    )),

    case_statement: $ => prec.left(seq(
      ci('CASE'),
      $.expression,
      ci('OF'),
      semiSep1($.case_limb),
      optional(seq(';', ci('OTHERWISE'), optional($.statement_sequence))),
      optional(';'),
      ci('END'),
    )),

    case_limb: $ => seq(
      commaSep1($.case_label),
      ':',
      $.statement,
    ),

    case_label: $ => choice(
      $.expression,
      seq($.expression, '..', $.expression),
    ),

    while_statement: $ => seq(
      ci('WHILE'),
      field('condition', $.expression),
      ci('DO'),
      field('body', $.statement),
    ),

    repeat_statement: $ => seq(
      ci('REPEAT'),
      $.statement_sequence,
      ci('UNTIL'),
      field('condition', $.expression),
    ),

    for_statement: $ => seq(
      ci('FOR'),
      field('variable', $.identifier),
      choice(
        seq(
          ':=',
          field('start', $.expression),
          choice(ci('TO'), ci('DOWNTO')),
          field('end', $.expression),
        ),
        seq(
          ci('IN'),
          field('collection', $.expression),
        ),
      ),
      ci('DO'),
      field('body', $.statement),
    ),

    with_statement: $ => seq(
      ci('WITH'),
      commaSep1($.variable_access),
      ci('DO'),
      field('body', $.statement),
    ),

    goto_statement: $ => seq(
      ci('GOTO'),
      $.label,
    ),

    // ==================== Expressions ====================
    // Precedence (lowest to highest):
    // 1. relational: = <> < <= > >= IN
    // 2. additive: + - OR OR_ELSE
    // 3. multiplicative: * / DIV REM MOD AND AND_THEN
    // 4. exponentiation: **
    // 5. unary: NOT + -
    // 6. type cast: ::

    expression: $ => choice(
      $.binary_expression,
      $.unary_expression,
      $.type_cast,
      $._primary_expression,
    ),

    binary_expression: $ => choice(
      // Relational operators (lowest precedence)
      prec.left(1, seq($.expression, '=', $.expression)),
      prec.left(1, seq($.expression, '<>', $.expression)),
      prec.left(1, seq($.expression, '<', $.expression)),
      prec.left(1, seq($.expression, '<=', $.expression)),
      prec.left(1, seq($.expression, '>', $.expression)),
      prec.left(1, seq($.expression, '>=', $.expression)),
      prec.left(1, seq($.expression, ci('IN'), $.expression)),

      // Additive operators
      prec.left(2, seq($.expression, '+', $.expression)),
      prec.left(2, seq($.expression, '-', $.expression)),
      prec.left(2, seq($.expression, ci('OR'), $.expression)),
      prec.left(2, seq($.expression, ci('OR_ELSE'), $.expression)),

      // Multiplicative operators
      prec.left(3, seq($.expression, '*', $.expression)),
      prec.left(3, seq($.expression, '/', $.expression)),
      prec.left(3, seq($.expression, ci('DIV'), $.expression)),
      prec.left(3, seq($.expression, ci('REM'), $.expression)),
      prec.left(3, seq($.expression, ci('MOD'), $.expression)),
      prec.left(3, seq($.expression, ci('AND'), $.expression)),
      prec.left(3, seq($.expression, ci('AND_THEN'), $.expression)),

      // Exponentiation (right-associative)
      prec.right(4, seq($.expression, '**', $.expression)),
    ),

    unary_expression: $ => choice(
      prec(5, seq(ci('NOT'), $.expression)),
      prec(5, seq('+', $.expression)),
      prec(5, seq('-', $.expression)),
    ),

    type_cast: $ => prec(6, seq(
      $._primary_expression,
      '::',
      $.type_identifier,
    )),

    _primary_expression: $ => choice(
      $.variable_access,
      $.function_call,
      $.integer_literal,
      $.real_literal,
      $.string_literal,
      $.nil_literal,
      $.set_constructor,
      $.parenthesized_expression,
    ),

    parenthesized_expression: $ => seq(
      '(',
      $.expression,
      ')',
    ),

    // ==================== Variable Access ====================
    variable_access: $ => choice(
      $.identifier,
      $.indexed_access,
      $.field_access,
      $.pointer_deref,
    ),

    indexed_access: $ => prec(7, seq(
      $.variable_access,
      '[',
      commaSep1($.expression),
      ']',
    )),

    field_access: $ => prec(7, seq(
      $.variable_access,
      '.',
      field('field', $.identifier),
    )),

    pointer_deref: $ => prec(7, seq(
      $.variable_access,
      '^',
    )),

    // ==================== Function Call ====================
    function_call: $ => prec.dynamic(2, seq(
      field('name', $.identifier),
      '(',
      commaSep($.actual_parameter),
      ')',
    )),

    // ==================== Constructors ====================
    // Set constructor: [expr, expr..expr, ...]
    // Also handles empty sets: []
    set_constructor: $ => seq(
      '[',
      optional(commaSep1($.set_member)),
      ']',
    ),

    set_member: $ => prec.left(choice(
      $.expression,
      seq($.expression, '..', $.expression),
    )),

    // ==================== Literals ====================
    nil_literal: $ => ci('NIL'),

    integer_literal: $ => choice(
      // Decimal integer
      /[0-9]+/,
      // Base-N notation: 2#10011
      /[0-9]+#[0-9A-Fa-f]+/,
      // Binary: %B'...'
      token(seq(/%[bB]/, "'", /[01]+/, "'")),
      // Octal: %O'...'
      token(seq(/%[oO]/, "'", /[0-7]+/, "'")),
      // Hex: %X'...'
      token(seq(/%[xX]/, "'", /[0-9A-Fa-f]+/, "'")),
    ),

    real_literal: $ => token(choice(
      // digits.digits
      seq(/[0-9]+/, '.', /[0-9]+/),
      // digits.digitsEdigits
      seq(/[0-9]+/, '.', /[0-9]+/, /[eEdDqQ]/, optional(/[+-]/), /[0-9]+/),
      // digits E digits
      seq(/[0-9]+/, /[eEdDqQ]/, optional(/[+-]/), /[0-9]+/),
    )),

    string_literal: $ => token(seq(
      "'",
      repeat(choice(
        /[^']/,
        "''",
      )),
      "'",
    )),

    // ==================== Identifiers ====================
    identifier: $ => /[a-zA-Z_$][a-zA-Z0-9_$]*/,

    // ==================== Comments ====================
    comment: $ => choice(
      // { ... } style
      token(seq('{', /[^}]*/, '}')),
      // (* ... *) style
      token(seq('(*', /(\*[^)]|[^*])*/, '*)')),
    ),

    // ==================== Attributes ====================
    attribute_list: $ => seq(
      '[',
      commaSep1($.attribute),
      ']',
    ),

    attribute: $ => seq(
      $.identifier,
      optional(seq('(', commaSep1($.expression), ')')),
    ),

    // ==================== Directives ====================
    directive: $ => choice(
      $.include_directive,
      $.dictionary_directive,
      $.title_directive,
      $.subtitle_directive,
    ),

    include_directive: $ => seq(
      ci('%INCLUDE'),
      $.string_literal,
    ),

    dictionary_directive: $ => seq(
      ci('%DICTIONARY'),
      $.string_literal,
    ),

    title_directive: $ => seq(
      ci('%TITLE'),
      $.string_literal,
    ),

    subtitle_directive: $ => seq(
      ci('%SUBTITLE'),
      $.string_literal,
    ),
  },
});
