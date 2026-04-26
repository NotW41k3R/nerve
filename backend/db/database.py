from pymongo import MongoClient

# MongoDB connection settings
MONGO_URI = "mongodb://localhost:27017"
DATABASE_NAME = "supply_chain"

# Create a connection to MongoDB
client = MongoClient(MONGO_URI)

# Export the database object
db = client[DATABASE_NAME]
