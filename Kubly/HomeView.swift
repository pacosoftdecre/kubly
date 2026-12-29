import SwiftUI
import SwiftData

struct HomeView: View {
    @Query(sort: \Box.name) private var boxes: [Box]
    @Query(sort: \Item.createdAt, order: .reverse) private var items: [Item]
    @State private var query = ""
    @State private var adding = false

    private var visible: [Item] {
        let all = items.filter { !$0.secret }
        let words = query.split(separator: " ").map(String.init)
            .filter { !["dove", "ho", "messo", "il", "lo", "la", "i", "gli", "le", "un", "una"].contains($0.lowercased()) }
        return all.filter { item in
            let text = [item.name, item.details, item.category,
                        item.tags.joined(separator: " "), item.box?.place ?? "", item.box?.code ?? ""].joined(separator: " ")
            return words.allSatisfy { text.localizedStandardContains($0) }
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if query.isEmpty {
                    let favorites = visible.filter { $0.favorite }
                    if !favorites.isEmpty {
                        Section("Preferiti") {
                            ForEach(favorites) { item in
                                NavigationLink { ItemDetailView(item: item) } label: { ItemRow(item: item) }
                            }
                        }
                    }
                    ForEach(Box.zones, id: \.self) { zone in
                        let inZone = boxes.filter { $0.parent == nil && $0.zone == zone }
                        if !inZone.isEmpty {
                            Section(zone) {
                                ForEach(inZone) { box in
                                    NavigationLink { BoxDetailView(box: box) } label: { BoxRow(box: box) }
                                }
                            }
                        }
                    }
                }
                Section(query.isEmpty ? "Oggetti" : "Risultati") {
                    ForEach(visible) { item in
                        NavigationLink { ItemDetailView(item: item) } label: { ItemRow(item: item) }
                    }
                    if visible.isEmpty { Text("Nessun oggetto").foregroundStyle(.secondary) }
                }
            }
            .navigationTitle("Kubly")
            .searchable(text: $query, prompt: "Dove ho messo il trapano?")
            .toolbar {
                Button { adding = true } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                    .accessibilityLabel("Aggiungi oggetto")
            }
            .sheet(isPresented: $adding) { BatchAddView() }
        }
    }
}
