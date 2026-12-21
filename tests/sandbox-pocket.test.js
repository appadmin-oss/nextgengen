/* The pocket libraries — the stand-ins for Express, the MongoDB driver and Mongoose that the Coding course's server
   weeks run on (assets/sandbox/code-sandbox.html, loaded by <script src="pocket:NAME">). A member is told their code
   moves to a real project unchanged, so each library is held here to the behaviour of the thing it stands in for,
   including the parts that surprise people: a string never matches an ObjectId in the driver while Mongoose casts
   it; a unique index treats a missing field as null; findByIdAndUpdate returns the OLD document and skips
   validators unless asked; a rejected async handler reaches the error handler, as in Express 5. The copies are read
   out of the sandbox page itself, so what is tested is what ships. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const page = fs.readFileSync(path.join(__dirname, '../assets/sandbox/code-sandbox.html'), 'utf8');
const libs = {};
for (const m of page.matchAll(/<script type="text\/plain" id="pocket-([a-z]+)">\n([\s\S]*?)<\/script>/g)) libs[m[1]] = m[2];
assert.deepEqual(Object.keys(libs).sort(), ['bcrypt', 'db', 'mongoose', 'server'], 'the sandbox carries the four pocket libraries');
for (const [name, text] of Object.entries(libs)) assert(!/<\/script|<!--/i.test(text), 'pocket-' + name + ' cannot sit in a data block');
const src = libs.server + '\n' + libs.db + '\n' + libs.mongoose + '\n' + libs.bcrypt;
const run = new Function(src + `
return (async () => {
  const out = [];
  const ok = (label, cond) => out.push((cond ? 'ok   ' : 'FAIL ') + label);
  // driver
  const client = new MongoClient("mongodb://localhost:27017");
  await client.connect();
  const db = client.db("ngg");
  const m = db.collection("members");
  await m.createIndex({ code: 1 }, { unique: true });
  const r = await m.insertOne({ code: "KN-1", name: "Ada", age: 12, centre: "KN", tags: ["robotics"] });
  ok('insertOne gives an ObjectId', r.insertedId instanceof ObjectId && /^[0-9a-f]{24}$/.test(String(r.insertedId)));
  await m.insertMany([{ code: "JS-1", name: "Bo", age: 15, centre: "JS" }, { code: "KN-2", name: "Cy", age: 9, centre: "KN", paid: true }]);
  let dup = null; try { await m.insertOne({ code: "KN-1", name: "X" }); } catch (e) { dup = e; }
  ok('unique index refuses with 11000', dup && dup.code === 11000 && /E11000/.test(dup.message));
  ok('find with $gt', (await m.find({ age: { $gt: 10 } }).toArray()).map(d => d.name).join() === 'Ada,Bo');
  ok('sort/limit/project', JSON.stringify(await m.find({}, { projection: { name: 1, _id: 0 } }).sort({ age: -1 }).limit(2).toArray()) === '[{"name":"Bo"},{"name":"Ada"}]');
  ok('$in and array contains', (await m.countDocuments({ centre: { $in: ["JS"] } })) === 1 && (await m.countDocuments({ tags: "robotics" })) === 1);
  ok('string id does not match ObjectId', (await m.findOne({ _id: String(r.insertedId) })) === null && (await m.findOne({ _id: r.insertedId })).name === 'Ada');
  const u = await m.updateOne({ code: "KN-1" }, { $set: { paid: true }, $inc: { age: 1 } });
  ok('updateOne counts', u.matchedCount === 1 && u.modifiedCount === 1 && (await m.findOne({ code: "KN-1" })).age === 13);
  ok('no-op update modifies 0', (await m.updateOne({ code: "KN-1" }, { $set: { paid: true } })).modifiedCount === 0);
  let bad = null; try { await m.updateOne({ code: "KN-1" }, { paid: false }); } catch (e) { bad = e; }
  ok('replacement refused', bad && /atomic operators/.test(bad.message));
  const got = await m.findOne({ code: "KN-1" }); got.name = "changed";
  ok('returned docs are copies', (await m.findOne({ code: "KN-1" })).name === 'Ada');
  ok('deleteOne', (await m.deleteOne({ code: "JS-1" })).deletedCount === 1 && (await m.countDocuments({})) === 2);
  let op = null; try { await m.find({ age: { $bigger: 3 } }).toArray(); } catch (e) { op = e; }
  ok('unknown operator rejects', op && /unknown operator/.test(op.message));
  let parse = null; try { await new MongoClient("localhost").connect(); } catch (e) { parse = e; }
  ok('bad uri rejects', parse && parse.name === 'MongoParseError');
  // mongoose
  const pending = mongoose.model('Early', new mongoose.Schema({ n: Number })).create({ n: 1 });
  await mongoose.connect("mongodb://localhost:27017/club");
  ok('buffered until connect', (await pending).n === 1);
  const schema = new mongoose.Schema({
    name: { type: String, required: [true, "Give the member a name"], trim: true, maxlength: 60 },
    age: { type: Number, min: 7, max: 25 },
    centre: { type: String, enum: ["KN", "JS", "IK"], uppercase: true },
    email: { type: String, match: /^[^@\\s]+@[^@\\s]+$/, unique: true, sparse: true, lowercase: true },
    skills: [String],
    paid: { type: Boolean, default: false },
  }, { timestamps: true });
  const Member = mongoose.model('Member', schema);
  ok('collection name plural', Member.collectionFor().collectionName === 'members');
  const ada = await Member.create({ name: "  Ada ", age: "12", centre: "kn", email: "ADA@x.ng", hacker: true });
  ok('cast, trim, uppercase, default, strict', ada.name === 'Ada' && ada.age === 12 && ada.centre === 'KN' && ada.paid === false && ada.hacker === undefined && ada.email === 'ada@x.ng');
  ok('id, __v, timestamps', typeof ada.id === 'string' && ada.__v === 0 && ada.createdAt instanceof Date);
  const j = JSON.parse(JSON.stringify(ada));
  ok('toJSON', j._id === ada.id && j.name === 'Ada' && Array.isArray(j.skills));
  let ve = null; try { await Member.create({ age: 3, centre: "LG", email: "nope" }); } catch (e) { ve = e; }
  ok('ValidationError messages', ve && ve.name === 'ValidationError' && ve.errors.name.message === 'Give the member a name' && ve.errors.age.message === 'Path \`age\` (3) is less than minimum allowed value (7).' && ve.errors.centre.message === '\`LG\` is not a valid enum value for path \`centre\`.' && ve.errors.email.kind === 'regexp');
  ok('message prefix', ve && ve.message.startsWith('Member validation failed: name: Give the member a name'));
  let ce = null; try { await Member.create({ name: "B", age: "old" }); } catch (e) { ce = e; }
  ok('cast error inside validation', ce && ce.errors.age.name === 'CastError' && /Cast to Number failed for value "old"/.test(ce.errors.age.message));
  let d2 = null; try { await Member.create({ name: "Ada2", email: "ada@x.ng" }); } catch (e) { d2 = e; }
  ok('unique -> 11000 not ValidationError', d2 && d2.code === 11000 && /dup key: \\{ email: "ada@x.ng" \\}/.test(d2.message));
  const T2 = mongoose.model('Tag', new mongoose.Schema({ label: String, slug: { type: String, unique: true } }));
  await T2.create({ label: 'a' }); let nul = null; try { await T2.create({ label: 'b' }); } catch (e) { nul = e; }
  ok('missing unique field counts as null', nul && nul.code === 11000 && /dup key: \\{ slug: null \\}/.test(nul.message));
  ok('findById with string', (await Member.findById(ada.id)).name === 'Ada');
  let badId = null; try { await Member.findById("abc"); } catch (e) { badId = e; }
  ok('findById bad id is CastError', badId && badId.name === 'CastError' && badId.message === 'Cast to ObjectId failed for value "abc" (type string) at path "_id" for model "Member"');
  ok('findById missing is null', (await Member.findById("665f00000000000000000000")) === null);
  await Member.create([{ name: "Bo", age: 15, centre: "JS" }, { name: "Cy", age: 9, centre: "KN", paid: true }]);
  const list = await Member.find({ centre: "KN" }).sort("-age").select("name age -_id").lean();
  ok('query chain', JSON.stringify(list) === '[{"name":"Ada","age":12},{"name":"Cy","age":9}]');
  ok('filter cast', (await Member.countDocuments({ age: { $gte: "10" } })) === 2);
  const old = await Member.findByIdAndUpdate(ada.id, { age: 13 });
  ok('findByIdAndUpdate returns old by default', old.age === 12 && (await Member.findById(ada.id)).age === 13);
  const after = await Member.findByIdAndUpdate(ada.id, { age: 99 }, { new: true });
  ok('no validators by default', after.age === 99);
  let uv = null; try { await Member.findByIdAndUpdate(ada.id, { age: 100 }, { new: true, runValidators: true }); } catch (e) { uv = e; }
  ok('runValidators', uv && uv.name === 'ValidationError' && uv.message.startsWith('Validation failed: age:'));
  ok('update unknown id null', (await Member.findByIdAndUpdate("665f00000000000000000000", { age: 1 })) === null);
  const doc = await Member.findOne({ name: "Bo" }); doc.age = 16; await doc.save();
  ok('save existing', (await Member.findOne({ name: "Bo" })).age === 16 && (await Member.countDocuments()) === 3);
  const gone = await Member.findByIdAndDelete(doc.id);
  ok('findByIdAndDelete', gone.name === 'Bo' && (await Member.countDocuments()) === 2);
  let ow = null; try { mongoose.model('Member', schema); } catch (e) { ow = e; }
  ok('overwrite model', ow && ow.name === 'OverwriteModelError' && mongoose.model('Member') === Member);
  // async server
  const app = express(); app.use(express.json());
  app.get('/m/:id', async (req, res) => { const d = await Member.findById(req.params.id); if (!d) return res.status(404).json({ error: 'none' }); res.json(d); });
  app.use((err, req, res, next) => { res.status(err.name === 'CastError' ? 400 : 500).json({ error: err.name }); });
  const a1 = await request(app, 'GET /m/' + ada.id), a2 = await request(app, 'GET /m/xyz'), a3 = await request(app, 'GET /m/665f00000000000000000000');
  ok('async route', a1.status === 200 && a1.json().name === 'Ada' && a2.status === 400 && a3.status === 404);
  const app2 = express(); app2.get('/boom', async () => { throw new Error('x'); });
  ok('rejected handler -> 500', (await request(app2, 'GET /boom')).status === 500);
  ok('sync call still works', call(app2, 'GET /nope').status === 404);
  // bcrypt: its calls and its shape (the digest itself is checked against Node's own SHA-256 below)
  const h1 = await bcrypt.hash('correct horse battery', 10), h2 = await bcrypt.hash('correct horse battery', 10);
  ok('bcrypt: a 60-character $2b$10$ hash', /^\\$2b\\$10\\$[./A-Za-z0-9]{53}$/.test(h1) && h1.length === 60);
  ok('bcrypt: a new salt for every hash', h1 !== h2 && h1.slice(0, 29) !== h2.slice(0, 29));
  ok('bcrypt: compare accepts the password and refuses one letter off', (await bcrypt.compare('correct horse battery', h1)) && !(await bcrypt.compare('correct horse batterY', h1)) && (await bcrypt.compare('correct horse battery', h2)));
  ok('bcrypt: getRounds reads a hash and a salt', bcrypt.getRounds(h1) === 10 && bcrypt.getRounds(await bcrypt.genSalt(12)) === 12);
  ok('bcrypt: only the first 72 bytes count', bcrypt.compareSync('a'.repeat(72) + 'X', bcrypt.hashSync('a'.repeat(72) + 'Y', 4)));
  ok('bcrypt: comparing with something that is not a hash is false', bcrypt.compareSync('x', 'not a hash') === false);
  let ia = null; try { await bcrypt.hash(undefined, 10); } catch (e) { ia = e; }
  ok('bcrypt: a missing password is refused', !!ia && /Illegal arguments/.test(ia.message));
  return out.join('\\n');
})();`);
/* The pocket bcrypt's digest, recomputed with Node's own SHA-256: a SHA-256 written by hand that is wrong in one
   constant still round-trips hash and compare perfectly, so only an independent implementation can catch it. */
{
  const crypto = require('node:crypto');
  const pocketBcrypt = new Function(libs.bcrypt + '\nreturn bcrypt;')();
  const ALPHA = './ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const encode = (bytes, n) => { let out = '', acc = 0, bits = 0; for (const b of bytes) { if (out.length >= n) break; acc = ((acc << 8) | b) & 0xffff; bits += 8; while (bits >= 6 && out.length < n) { bits -= 6; out += ALPHA[(acc >> bits) & 63]; } } if (out.length < n && bits > 0) out += ALPHA[(acc << (6 - bits)) & 63]; return out; };
  const derive = (password, cost, salt) => {
    const block = Buffer.concat([Buffer.from(salt, 'latin1'), Buffer.from('$'), Buffer.from(password, 'utf8').subarray(0, 72)]);
    let d = crypto.createHash('sha256').update(block).digest();
    for (let i = 1; i < 2 ** Math.min(cost, 12); i++) d = crypto.createHash('sha256').update(Buffer.concat([d, block])).digest();
    return encode(d, 31);
  };
  for (const [password, cost] of [['correct horse battery', 4], ['ọ̀rọ̀ aṣínà 🔐', 6], ['', 5], ['x'.repeat(100), 4]]) {
    const salt = '$2b$' + String(cost).padStart(2, '0') + '$' + 'abcdefghijklmnopqrstuv';
    assert.equal(pocketBcrypt.hashSync(password, salt), salt + derive(password, cost, 'abcdefghijklmnopqrstuv'), 'pocket bcrypt digest for ' + JSON.stringify(password));
  }
  console.log('Pocket bcrypt: the digest matches Node\'s SHA-256 for four passwords, Yoruba diacritics and an emoji among them.');
}

run().then(report => {
  console.log(report);
  const failed = report.split('\n').filter(line => line.startsWith('FAIL'));
  assert.equal(failed.length, 0, failed.join('; '));
  console.log('Pocket libraries: ' + report.split('\n').length + ' behaviours of Express, the MongoDB driver, Mongoose and bcrypt passed.');
}).catch(error => { console.error(error); process.exit(1); });
