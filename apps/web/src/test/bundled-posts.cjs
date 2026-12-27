const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../../content/blog-posts");
module.exports.bundledPosts=Object.fromEntries(fs.readdirSync(root,{recursive:true}).filter(file=>file.endsWith(".json")).map(file=>[file.replaceAll("\\","/"),JSON.parse(fs.readFileSync(path.join(root,file),"utf8"))]));
