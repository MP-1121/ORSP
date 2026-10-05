export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="W-full max-w-md rounded-lg bg-white p-8 shadow-md">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">
          ORSP Grant Portal
        </h1>

        <p className="mb-8 text-gray-600">
          Office of Sponsored Research Programs
        </p>

        <div className="space-y-4">
          <button className="w-full rounded-md bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700">
            Login
          </button>

          <button className="w-full rounded-md border border-gray-300 px-4 py-3 font-medium text-gray-700 hover:bg-gray-50">
            Create Account
          </button>
        </div>
      </div>
    </main>
  );
}
