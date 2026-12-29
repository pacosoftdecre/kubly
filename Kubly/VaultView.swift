import SwiftUI
import SwiftData
import LocalAuthentication

struct VaultView: View {
    @Query(sort: \Item.name) private var items: [Item]
    @Environment(\.scenePhase) private var phase
    @State private var unlocked = false
    @State private var adding = false
    @State private var message = ""

    var body: some View {
        NavigationStack {
            Group {
                if unlocked {
                    List(items.filter { $0.secret }) { item in
                        NavigationLink { ItemDetailView(item: item) } label: { ItemRow(item: item) }
                    }
                    .toolbar {
                        Button("Aggiungi", systemImage: "plus") { adding = true }
                        Button("Blocca", systemImage: "lock") { unlocked = false }
                    }
                } else {
                    VStack(spacing: 16) {
                        Image(systemName: "lock.shield").font(.system(size: 64)).foregroundStyle(.indigo)
                        Button("Sblocca con Face ID", action: unlock).buttonStyle(.borderedProminent)
                        Text(message).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    .padding()
                }
            }
            .navigationTitle("Preziosi")
            .sheet(isPresented: $adding) { ItemFormView(startSecret: true) }
        }
        .onChange(of: phase) { _, value in
            if value == .background { unlocked = false }
        }
    }

    private func unlock() {
        let auth = LAContext()
        var error: NSError?
        // Face ID, con il codice del telefono come riserva
        guard auth.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            message = "Imposta un codice o Face ID sull'iPhone per usare questa sezione."
            return
        }
        auth.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Apri gli oggetti preziosi") { ok, _ in
            DispatchQueue.main.async {
                unlocked = ok
                message = ok ? "" : "Accesso non riuscito."
            }
        }
    }
}
