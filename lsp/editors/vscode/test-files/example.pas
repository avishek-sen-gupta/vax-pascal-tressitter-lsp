PROGRAM Example(OUTPUT);

{ This is a sample VAX Pascal program for testing the extension }

CONST
  MaxItems = 100;
  Pi = 3.14159;
  Greeting = 'Hello, World!';

TYPE
  ItemRange = 1..MaxItems;
  Color = (Red, Green, Blue);
  ItemArray = ARRAY [ItemRange] OF INTEGER;
  PersonRecord = RECORD
    Name : VARYING [80] OF CHAR;
    Age  : INTEGER;
    Score : REAL;
  END;

VAR
  Items : ItemArray;
  Count : INTEGER;
  Person : PersonRecord;
  Done : BOOLEAN;

PROCEDURE Initialize(VAR A : ItemArray; Size : INTEGER);
VAR
  I : INTEGER;
BEGIN
  FOR I := 1 TO Size DO
    A[I] := 0;
END;

FUNCTION Factorial(N : INTEGER) : INTEGER;
BEGIN
  IF N <= 1 THEN
    Factorial := 1
  ELSE
    Factorial := N * Factorial(N - 1);
END;

(* Main program body *)
BEGIN
  Initialize(Items, MaxItems);
  Count := 0;
  Done := FALSE;

  WHILE NOT Done DO
  BEGIN
    Count := Count + 1;
    Items[Count] := Factorial(Count);
    WRITELN('Factorial(', Count:1, ') = ', Items[Count]:1);

    IF Count >= 10 THEN
      Done := TRUE;
  END;

  Person.Name := 'Alice';
  Person.Age := 30;
  Person.Score := 95.5;

  WRITELN;
  WRITELN('Name: ', Person.Name);
  WRITELN('Age:  ', Person.Age:1);
  WRITELN('Score: ', Person.Score:5:1);
  WRITELN('Done. Computed ', Count:1, ' factorials.');
END.
