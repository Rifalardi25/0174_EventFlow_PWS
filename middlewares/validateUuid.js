const AppError = require("../utils/appError");
const { isValidUUID } = require("../utils/validator");

function validateUuidParam(...paramNames) {
  const names = paramNames.length > 0 ? paramNames : ["id"];

  return (req, res, next) => {
    const errors = [];

    for (const name of names) {
      const value = req.params[name];
      if (value !== undefined && !isValidUUID(value)) {
        errors.push({
          field: name,
          message: `Parameter ${name} harus berupa UUID yang valid`,
        });
      }
    }

    if (errors.length > 0) {
      return next(new AppError("Format parameter ID tidak valid", 400, errors));
    }

    return next();
  };
}

module.exports = validateUuidParam;
