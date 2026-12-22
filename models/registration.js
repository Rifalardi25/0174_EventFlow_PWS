module.exports = (sequelize, DataTypes) => {
  const Registration = sequelize.define(
    "Registration",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "users",
          key: "id",
        },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      event_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "events",
          key: "id",
        },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      ticket_code: {
        type: DataTypes.STRING(32),
        allowNull: false,
        unique: true,
      },
      status: {
        type: DataTypes.ENUM("registered", "attended", "cancelled"),
        allowNull: false,
        defaultValue: "registered",
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      registered_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      checked_in_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: "registrations",
      underscored: true,
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      indexes: [
        {
          unique: true,
          name: "uq_registrations_user_event",
          fields: ["user_id", "event_id"],
        },
      ],
    }
  );

  return Registration;
};
