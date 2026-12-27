module.exports = "data:font/ttf;base64," + require("node:fs").readFileSync(require("node:path").join(__dirname,"../server/assets/Inter.ttf")).toString("base64");
