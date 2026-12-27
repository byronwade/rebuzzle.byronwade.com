module.exports = (request, options) => options.defaultResolver(request.endsWith("?raw") ? request.slice(0,-4) : request, options);
