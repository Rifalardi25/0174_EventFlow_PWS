module.exports = (sequelize, DataTypes) => {
  const Event = sequelize.define(
    "Event",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      category_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "categories",
          key: "id",
        },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      organizer_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "users",
          key: "id",
        },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      title: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      slug: {
        type: DataTypes.STRING(180),
        allowNull: false,
        unique: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      location: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      event_type: {
        type: DataTypes.ENUM("offline", "online", "hybrid"),
        allowNull: false,
        defaultValue: "offline",
      },
      start_time: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      end_time: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      registration_deadline: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      quota: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: true,
          min: 1,
        },
      },
      status: {
        type: DataTypes.ENUM(
          "draft",
          "open",
          "closed",
          "completed",
          "cancelled"
        ),
        allowNull: false,
        defaultValue: "draft",
      },
    },
    {
      tableName: "events",
      underscored: true,
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
      validate: {
        validEventSchedule() {
          const start = new Date(this.start_time);
          const end = new Date(this.end_time);
          const deadline = new Date(this.registration_deadline);

          if (end <= start) {
            throw new Error("end_time harus lebih besar dari start_time.");
          }

          if (deadline > start) {
            throw new Error(
              "registration_deadline tidak boleh melewati start_time."
            );
          }
        },
      },
    }
  );

  return Event;
};
