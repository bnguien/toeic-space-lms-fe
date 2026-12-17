/**
 * Contract check for the writes the teacher assistant may perform (W1–W15): the FE API client functions the teacher
 * pages use must read the same JSON the BE controllers return (field names, camelCase, nullability, primitive kinds
 * and enum values).
 *
 * BE side: tests/fixtures/teacher-write-contract.json, a snapshot of the C# response DTOs and actions. When the BE
 * source is available (TOEICSPACE_BE_DIR, or a sibling ../wt-be-assistant or ../toeic-space-lms-be checkout) the
 * snapshot is re-derived from the C# and must be current; regenerate it with UPDATE_CONTRACT=1 npm test.
 * FE side: the TypeScript compiler resolves the awaited return type of each API client function.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SNAPSHOT = path.join(ROOT, "tests/fixtures/teacher-write-contract.json");

/**
 * The writes. `fe` resolves a type from a module export: a step "()" takes the return type of a call, a name takes
 * a property; a function at the end yields its awaited return type. `fe: "void"` = the client ignores the body.
 */
const WRITES = [
  {
    w: "W1",
    route: "POST api/v1/classes/{classId:guid}/assignments",
    be: { service: "Classroom", controller: "ClassAssignmentsController", action: "Create" },
    dto: "ClassAssignmentDto",
    fe: {
      file: "src/modules/assignments/api/class-assignments.api.ts",
      path: ["classAssignmentsApi", "create"],
    },
  },
  {
    w: "W2",
    route: "PUT api/v1/classes/{classId:guid}/assignments/{assignmentId:guid}",
    be: { service: "Classroom", controller: "ClassAssignmentsController", action: "Update" },
    dto: "ClassAssignmentDto",
    fe: {
      file: "src/modules/assignments/api/class-assignments.api.ts",
      path: ["classAssignmentsApi", "update"],
    },
  },
  {
    w: "W3",
    route: "PATCH api/v1/classes/{classId:guid}/assignments/{assignmentId:guid}/status",
    be: { service: "Classroom", controller: "ClassAssignmentsController", action: "Status" },
    dto: "ClassAssignmentDto",
    fe: {
      file: "src/modules/assignments/api/class-assignments.api.ts",
      path: ["classAssignmentsApi", "setStatus"],
    },
  },
  {
    w: "W4",
    route: "POST api/v1/classes/{classId:guid}/posts",
    be: { service: "Classroom", controller: "ClassPostsController", action: "Create" },
    dto: "PostCreatedResponse",
    fe: { file: "src/modules/classroom/api/posts.api.ts", path: ["postsApi", "create"] },
  },
  {
    w: "W5",
    route:
      "PUT api/v1/classes/{classId:guid}/assignments/{assignmentId:guid}/submissions/{studentId:guid}/versions/{submissionId:guid}/grade",
    be: {
      service: "Classroom",
      controller: "ClassAssignmentsController",
      action: "GradeSubmission",
    },
    dto: "SavedAssignmentGradeDto",
    fe: {
      file: "src/modules/assignments/api/class-assignments.api.ts",
      path: ["classAssignmentsApi", "gradeSubmission"],
    },
  },
  {
    w: "W6",
    route:
      "PUT api/v1/classes/{classId:guid}/assignments/{assignmentId:guid}/students/{studentId:guid}/feedback",
    be: { service: "Classroom", controller: "ClassAssignmentsController", action: "SaveFeedback" },
    dto: "AssignmentFeedbackDto",
    nullable: true,
    fe: {
      file: "src/modules/assignments/api/class-assignments.api.ts",
      path: ["classAssignmentsApi", "saveFeedback"],
    },
  },
  {
    w: "W7",
    route: "PUT api/v1/class-sessions/{sessionId:guid}/attendance/{studentId:guid}",
    be: { service: "Classroom", controller: "AttendanceController", action: "Record" },
    dto: null,
    // The pages record attendance through the bulk PUT (same 204); the roster reads AttendanceRecordDto (below).
    fe: "void",
  },
  {
    w: "W8",
    route: "POST api/v1/classes/{classId:guid}/meetings/instant",
    be: { service: "Classroom", controller: "InstantMeetingsController", action: "Create" },
    dto: "InstantMeetingDto",
    fe: {
      file: "src/modules/classroom/api/instantMeetings.ts",
      path: ["instantMeetings", "()", "start"],
    },
  },
  {
    w: "W9",
    route:
      "PUT api/v1/classes/{classId:guid}/gradebook/assignments/{assignmentId:guid}/publication",
    be: { service: "Classroom", controller: "GradebookController", action: "Publish" },
    dto: null,
    fe: {
      file: "src/modules/teacher/api/gradebook.api.ts",
      path: ["gradebookApi", "setPublication"],
    },
  },
  {
    w: "W10",
    route: "POST api/v1/class-sessions",
    be: { service: "Classroom", controller: "ClassSessionsController", action: "Create" },
    dto: "SessionView",
    fe: { file: "src/modules/admin/api/sessions.api.ts", path: ["sessionsApi", "create"] },
  },
  {
    w: "W11",
    route: "POST api/v1/class-sessions/{id:guid}/cancel",
    be: { service: "Classroom", controller: "ClassSessionsController", action: "Cancel" },
    dto: "SessionView",
    fe: { file: "src/modules/admin/api/sessions.api.ts", path: ["sessionsApi", "cancel"] },
  },
  {
    w: "W12",
    route: "POST api/v1/classes/{classId:guid}/materials",
    be: { service: "Classroom", controller: "ClassroomMaterialsController", action: "Create" },
    dto: "ClassroomMaterialView",
    fe: { file: "src/modules/classroom/api/materials.api.ts", path: ["materialsApi", "create"] },
  },
  {
    w: "W13",
    route: "POST api/v1/class-sessions/{id:guid}/complete",
    be: { service: "Classroom", controller: "ClassSessionsController", action: "Complete" },
    dto: "SessionView",
    fe: { file: "src/modules/admin/api/sessions.api.ts", path: ["sessionsApi", "complete"] },
  },
  // W14 (POST api/v1/messaging/conversations[/{conversationId:guid}/messages]) lives on feat/teacher-student-messaging:
  // add it here when that branch is merged (ConversationDto / MessageDto vs modules/messaging/api/messaging.api.ts).
  {
    w: "W15",
    route: "POST api/v1/practice-sets",
    be: { service: "Assessment", controller: "PracticeSetsController", action: "Create" },
    dto: "PracticeSetDetailDto",
    fe: {
      file: "src/modules/practice/api/practice-sets.api.ts",
      path: ["practiceSetsApi", "create"],
    },
  },
];

/** Read models of the same writes the teacher pages show (W7 has no body). */
const READ_MODELS = [
  {
    name: "attendance record (W7 roster)",
    dto: "AttendanceRecordDto",
    fe: { file: "src/modules/teacher/api/attendance.api.ts", type: "AttendanceRecord" },
  },
];

/** Enum values the FE deliberately does not accept, with the reason. */
const FE_ENUM_EXCLUSIONS = {
  // Internal kind of practice drawn for a class assignment: CreatePracticeSet rejects it, lists filter it out.
  PracticeSetKind: ["Assignment"],
};

/* ---------- BE: C# parsing ---------- */

function findBeDir() {
  const candidates = [
    process.env.TOEICSPACE_BE_DIR,
    path.join(ROOT, "../wt-be-assistant"),
    path.join(ROOT, "../toeic-space-lms-be"),
  ].filter(Boolean);
  return candidates.find((dir) => existsSync(path.join(dir, "src/Services/Classroom")));
}

function csFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "bin" || name === "obj" || name.startsWith(".")) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) csFiles(full, out);
    else if (name.endsWith(".cs")) out.push(full);
  }
  return out;
}

/** System.Text.Json's camelCase policy (JsonNamingPolicy.CamelCase). */
function camel(name) {
  const chars = [...name];
  for (let i = 0; i < chars.length; i += 1) {
    if (i === 1 && chars[i] === chars[i].toLowerCase()) break;
    const next = chars[i + 1];
    if (i > 0 && next !== undefined && next === next.toLowerCase() && next !== next.toUpperCase())
      break;
    chars[i] = chars[i].toLowerCase();
  }
  return chars.join("");
}

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if ("<([{".includes(c)) depth += 1;
    else if (">)]}".includes(c)) depth -= 1;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

function matching(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function indexBe(beDir) {
  const records = new Map();
  const enums = new Map();
  const sources = [];
  for (const service of ["Classroom", "Assessment"])
    for (const file of csFiles(path.join(beDir, "src/Services", service))) {
      const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
      sources.push({ file, text, service });
      for (const match of text.matchAll(/\brecord\s+(\w+)\s*\(/g)) {
        const open = match.index + match[0].length - 1;
        const close = matching(text, open);
        if (close > 0 && !records.has(match[1]))
          records.set(match[1], text.slice(open + 1, close).replace(/\/\/[^\n]*/g, ""));
      }
      for (const match of text.matchAll(/\benum\s+(\w+)\s*\{([^}]*)\}/g)) {
        const values = match[2]
          .replace(/\/\/\/[^\n]*|\/\/[^\n]*/g, "")
          .split(",")
          .map((entry) =>
            entry
              .replace(/\[[^\]]*\]/g, "")
              .split("=")[0]
              .trim(),
          )
          .filter(Boolean);
        if (!enums.has(match[1])) enums.set(match[1], values);
      }
    }
  return { records, enums, sources };
}

const STRINGS = new Set(["Guid", "string", "DateTime", "DateTimeOffset", "DateOnly", "TimeOnly"]);
const NUMBERS = new Set(["int", "long", "decimal", "double", "float", "short", "byte"]);
const LISTS = /^(?:IReadOnlyList|List|IEnumerable|IReadOnlyCollection|ICollection)<(.+)>$/;

function shapeOf(csType, index, needed) {
  const type = csType.trim().replace(/\?$/, "");
  if (STRINGS.has(type)) return "string";
  if (NUMBERS.has(type)) return "number";
  if (type === "bool") return "boolean";
  const list = LISTS.exec(type) ?? (/^(.+)\[\]$/.exec(type) && [null, type.slice(0, -2)]);
  if (list) return `array:${shapeOf(list[1], index, needed)}`;
  if (index.enums.has(type)) {
    needed.enums.add(type);
    return `enum:${type}`;
  }
  if (index.records.has(type)) {
    needed.dtos.add(type);
    return `object:${type}`;
  }
  return `unknown:${type}`;
}

function parseRecord(name, index, needed) {
  return splitTopLevel(index.records.get(name)).map((parameter) => {
    const optional = /JsonIgnore\s*\(\s*Condition\s*=\s*JsonIgnoreCondition\.WhenWritingNull/.test(
      parameter,
    );
    const clean = parameter
      .replace(/\[[^\]]*\]/g, "")
      .split("=")[0]
      .trim();
    const words = clean.split(/\s+/);
    const field = words.pop();
    const type = words.join(" ");
    return {
      name: camel(field),
      type: shapeOf(type, index, needed),
      nullable: type.endsWith("?"),
      optional,
    };
  });
}

/** The route and the response of a controller action, read from the C#. */
function parseAction({ controller, action }, index) {
  const source = index.sources.find((item) =>
    new RegExp(`class\\s+${controller}\\b`).test(item.text),
  );
  assert.ok(source, `${controller} not found`);
  const start = source.text.search(new RegExp(`class\\s+${controller}\\b`));
  const nextClass = source.text.slice(start + 1).search(/\n[^\n]*\bclass\s+\w+/);
  const body = source.text.slice(start, nextClass < 0 ? undefined : start + 1 + nextClass);
  const header = source.text.slice(0, start);
  const classRoute = [...header.matchAll(/Route\("([^"]+)"\)/g)].at(-1)?.[1] ?? "";
  const signature = new RegExp(`public\\s+[^\\n;{]*\\b${action}\\s*\\(`).exec(body);
  assert.ok(signature, `${controller}.${action} not found`);
  const before = body.slice(0, signature.index);
  const http = [...before.matchAll(/\[Http(Get|Post|Put|Patch|Delete)(?:\("([^"]*)"\))?/g)].at(-1);
  const template = http[2] ?? "";
  const route = template.startsWith("api/")
    ? template
    : [classRoute, template].filter(Boolean).join("/");
  const rest = body.slice(signature.index);
  const end = rest.slice(1).search(/\n\s*\[(?:Http|ProducesResponseType)/);
  const method = rest.slice(0, end < 0 ? undefined : end + 1);
  const attributes = before.slice(http.index);
  const returns = /Task<(?:ActionResult<)?([\w?]+)>?>/.exec(method)?.[1] ?? null;
  return {
    route: `${http[1].toUpperCase()} ${route}`,
    returns,
    noContent: /\bNoContent\(\)/.test(method),
    mentions: (name) => new RegExp(`\\b${name}\\b`).test(method + attributes),
  };
}

function deriveContract(beDir) {
  const index = indexBe(beDir);
  const needed = { dtos: new Set(), enums: new Set() };
  const actions = {};
  for (const write of WRITES) {
    const parsed = parseAction(write.be, index);
    actions[write.w] = {
      route: parsed.route,
      response: write.dto
        ? parsed.mentions(write.dto)
          ? write.dto
          : `MISSING ${write.dto} (returns ${parsed.returns})`
        : parsed.noContent
          ? "204"
          : `NOT 204 (returns ${parsed.returns})`,
      nullable: Boolean(parsed.returns?.endsWith("?")),
    };
    if (write.dto) needed.dtos.add(write.dto);
  }
  for (const model of READ_MODELS) needed.dtos.add(model.dto);
  const dtos = {};
  const done = new Set();
  while ([...needed.dtos].some((name) => !done.has(name)))
    for (const name of [...needed.dtos]) {
      if (done.has(name)) continue;
      done.add(name);
      assert.ok(index.records.has(name), `record ${name} not found in the BE source`);
      dtos[name] = parseRecord(name, index, needed);
    }
  const enums = {};
  for (const name of [...needed.enums].sort()) enums[name] = index.enums.get(name);
  const sorted = (object) =>
    Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
  return { actions, dtos: sorted(dtos), enums };
}

/* ---------- FE: TypeScript types ---------- */

function createChecker(files) {
  const config = ts.readConfigFile(path.join(ROOT, "tsconfig.app.json"), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
  const program = ts.createProgram(
    files.map((file) => path.join(ROOT, file)),
    { ...parsed.options, noEmit: true },
  );
  return { program, checker: program.getTypeChecker() };
}

function exportOf(program, checker, file, name) {
  const source = program.getSourceFile(path.join(ROOT, file));
  assert.ok(source, `${file} not loaded`);
  const moduleSymbol = checker.getSymbolAtLocation(source);
  const symbol = checker.getExportsOfModule(moduleSymbol).find((item) => item.name === name);
  assert.ok(symbol, `${file} does not export ${name}`);
  return { symbol, source };
}

function resolveFe(program, checker, spec) {
  if (spec.type) {
    const { symbol } = exportOf(program, checker, spec.file, spec.type);
    return checker.getDeclaredTypeOfSymbol(symbol);
  }
  const [first, ...steps] = spec.path;
  const { symbol, source } = exportOf(program, checker, spec.file, first);
  let type = checker.getTypeOfSymbolAtLocation(symbol, source);
  for (const step of steps) {
    if (step === "()") type = type.getCallSignatures()[0].getReturnType();
    else {
      const property = type.getProperty(step);
      assert.ok(property, `${spec.path.join(".")}: no ${step}`);
      type = checker.getTypeOfSymbolAtLocation(property, source);
    }
  }
  const call = type.getCallSignatures()[0];
  if (!call) return type;
  const returned = call.getReturnType();
  return checker.getAwaitedType(returned) ?? returned;
}

const F = ts.TypeFlags;
const isNullish = (type) => (type.flags & (F.Null | F.Undefined | F.Void)) !== 0;
const members = (type) => (type.isUnion() ? type.types : [type]);
const withoutNullish = (type) => members(type).filter((member) => !isNullish(member));

/** Compares one FE type with one BE shape; every problem is pushed to `problems`. */
function compare(checker, feType, shape, contract, where, problems) {
  const present = withoutNullish(feType);
  if (shape.startsWith("object:")) {
    const dto = shape.slice(7);
    if (present.length !== 1) {
      problems.push(
        `${where}: expected one object type for ${dto}, FE has ${checker.typeToString(feType)}`,
      );
      return;
    }
    const object = present[0];
    const feNames = object.getProperties().map((property) => property.name);
    for (const field of contract.dtos[dto]) {
      const property = object.getProperty(field.name);
      if (!property) {
        const casing = feNames.find((name) => name.toLowerCase() === field.name.toLowerCase());
        problems.push(
          casing
            ? `${where}.${field.name}: FE spells it "${casing}" (BE JSON is "${field.name}")`
            : `${where}.${field.name}: sent by ${dto} but missing in the FE type`,
        );
        continue;
      }
      const declaration = property.valueDeclaration ?? property.declarations?.[0];
      const propertyType = checker.getTypeOfSymbolAtLocation(property, declaration);
      const optional = (property.flags & ts.SymbolFlags.Optional) !== 0;
      const allowsNull = members(propertyType).some(isNullish) || optional;
      if ((field.nullable || field.optional) && !allowsNull)
        problems.push(`${where}.${field.name}: BE may send null, the FE type does not allow it`);
      compare(checker, propertyType, field.type, contract, `${where}.${field.name}`, problems);
    }
    const beNames = new Set(contract.dtos[dto].map((field) => field.name));
    for (const name of feNames)
      if (!beNames.has(name))
        problems.push(`${where}.${name}: FE expects it, ${dto} never sends it`);
    return;
  }
  if (shape.startsWith("array:")) {
    const array = present.length === 1 && checker.isArrayType(present[0]) ? present[0] : null;
    if (!array) {
      problems.push(`${where}: BE sends an array, FE has ${checker.typeToString(feType)}`);
      return;
    }
    const [element] = checker.getTypeArguments(array);
    compare(checker, element, shape.slice(6), contract, `${where}[]`, problems);
    return;
  }
  const kinds = {
    string: F.StringLike,
    number: F.NumberLike,
    boolean: F.BooleanLike,
  };
  if (shape.startsWith("enum:")) {
    const name = shape.slice(5);
    if (!present.every((member) => member.flags & F.StringLike)) {
      problems.push(
        `${where}: BE sends ${name} as a string, FE has ${checker.typeToString(feType)}`,
      );
      return;
    }
    if (present.some((member) => member.flags & F.String)) return; // plain string accepts every value
    const feValues = present.map((member) => member.value);
    const beValues = contract.enums[name];
    const excluded = FE_ENUM_EXCLUSIONS[name] ?? [];
    for (const value of feValues)
      if (!beValues.includes(value))
        problems.push(`${where}: FE value "${value}" is not a ${name} value`);
    for (const value of beValues)
      if (!feValues.includes(value) && !excluded.includes(value))
        problems.push(`${where}: ${name} value "${value}" is not accepted by the FE type`);
    return;
  }
  const flag = kinds[shape];
  if (!flag) {
    problems.push(`${where}: unknown BE shape ${shape}`);
    return;
  }
  if (!present.length || !present.every((member) => member.flags & flag))
    problems.push(`${where}: BE sends ${shape}, FE has ${checker.typeToString(feType)}`);
}

/* ---------- tests ---------- */

const loadSnapshot = () => JSON.parse(readFileSync(SNAPSHOT, "utf8"));

test("BE snapshot: W1–W15 routes, responses and DTOs match the C# source (when available)", (t) => {
  const beDir = findBeDir();
  if (!beDir) {
    t.skip("BE source not found (set TOEICSPACE_BE_DIR); using the committed snapshot");
    return;
  }
  const derived = deriveContract(beDir);
  if (process.env.UPDATE_CONTRACT === "1")
    writeFileSync(SNAPSHOT, `${JSON.stringify(derived, null, 2)}\n`);
  for (const write of WRITES) {
    assert.equal(derived.actions[write.w].route, write.route, `${write.w} route`);
    assert.equal(
      derived.actions[write.w].response,
      write.dto ?? "204",
      `${write.w} response of ${write.be.controller}.${write.be.action}`,
    );
  }
  assert.deepEqual(
    loadSnapshot(),
    derived,
    "tests/fixtures/teacher-write-contract.json is stale: run UPDATE_CONTRACT=1 npm test",
  );
});

test("FE API clients read the BE JSON of W1–W15: field names, casing, nullability, kinds, enum values", () => {
  const contract = loadSnapshot();
  const specs = [...WRITES.filter((write) => write.fe !== "void"), ...READ_MODELS];
  const { program, checker } = createChecker([...new Set(specs.map((spec) => spec.fe.file))]);
  const problems = [];
  for (const spec of specs) {
    const label = spec.w ? `${spec.w} ${spec.fe.path.join(".")}` : spec.name;
    const feType = resolveFe(program, checker, spec.fe);
    if (!spec.dto) {
      if (!(feType.flags & (F.Void | F.Undefined)))
        problems.push(`${label}: BE answers 204, FE expects ${checker.typeToString(feType)}`);
      continue;
    }
    const nullable = spec.w ? contract.actions[spec.w].nullable : false;
    if (nullable && !members(feType).some(isNullish))
      problems.push(`${label}: BE may answer null, FE type does not allow it`);
    compare(checker, feType, `object:${spec.dto}`, contract, label, problems);
  }
  for (const write of WRITES.filter((item) => item.fe === "void"))
    assert.equal(contract.actions[write.w].response, "204", `${write.w} has no body`);
  assert.deepEqual(problems, []);
});
