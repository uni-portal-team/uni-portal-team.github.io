document.addEventListener("DOMContentLoaded", () => {
  loadProfessors();
  loadDepartments();
});
async function loadDepartments() {
  const departmentSelect = document.getElementById("prof-dept-id");
  try {
    const res = await fetch("/admin/departments");
    const departments = await res.json();
    departmentSelect.innerHTML = `<option value="">Select Department</option>`;
    departments.forEach((dept) => {
      const option = document.createElement("option");
      option.value = dept.department_id;
      option.textContent = dept.name;
      departmentSelect.appendChild(option);
    });
  } catch (err) {
    console.error("Failed to load departments", err);
  }
}

document
  .getElementById("add-professor-form")
  ?.addEventListener("submit", async function (e) {
    e.preventDefault();

    const departmentIdRaw = document.getElementById("prof-dept-id").value;

    const payload = {
      firstName: document.getElementById("prof-first-name").value.trim(),
      lastName: document.getElementById("prof-last-name").value.trim(),
      email: document.getElementById("prof-email").value.trim(),
      dateOfBirth: document.getElementById("prof-dob").value,
      phone: document.getElementById("prof-phone").value.trim(),
      address: document.getElementById("prof-address").value.trim(),
      password: document.getElementById("prof-password").value,
      hireDate: document.getElementById("prof-hire-date").value,
      title: document.getElementById("prof-title").value.trim(),
      office: document.getElementById("prof-office").value.trim(),
      officeHours: document.getElementById("prof-office-hours").value.trim(),
      professorNumber: document.getElementById("prof-number").value.trim(),
      departmentId: departmentIdRaw ? parseInt(departmentIdRaw) : null,
    };

    if (Object.values(payload).some((val) => !val)) {
      alert("Please fill in all fields.");
      return;
    }

    try {
      const res = await fetch("/admin/add-professor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      alert(data.message);
      loadProfessors();
    } catch (err) {
      console.error("Add Professor Error:", err);
      alert("Failed to add professor.");
    }
  });

// Load all professors and display in table
// async function loadProfessors() {
//   try {
//     const res = await fetch("/admin/professors");
//     const professors = await res.json();
//     const tbody = document.querySelector("#professorsTable tbody");
//     tbody.innerHTML = "";

//     professors.forEach((prof) => {
//       const tr = document.createElement("tr");
//       tr.innerHTML = `
//         <td><input type="text" value="${
//           prof.first_name || ""
//         }" class="prof-first"></td>
//         <td><input type="text" value="${
//           prof.last_name || ""
//         }" class="prof-last"></td>
//         <td><input type="email" value="${
//           prof.email || ""
//         }" class="prof-email"></td>
//         <td><input type="date" value="${
//           prof.date_of_birth ? prof.date_of_birth.split("T")[0] : ""
//         }" class="prof-dob"></td>
//         <td><input type="text" value="${
//           prof.phone || ""
//         }" class="prof-phone"></td>
//         <td><input type="text" value="${
//           prof.address || ""
//         }" class="prof-address"></td>
//         <td><input type="date" value="${
//           prof.hire_date ? prof.hire_date.split("T")[0] : ""
//         }" class="prof-hire"></td>
//         <td><input type="text" value="${
//           prof.title || ""
//         }" class="prof-title"></td>
//         <td><input type="text" value="${
//           prof.office || ""
//         }" class="prof-office"></td>
//         <td><input type="text" value="${
//           prof.office_hours || ""
//         }" class="prof-office-hours"></td>
//         <td><input type="text" value="${
//           prof.professor_number || ""
//         }" class="prof-number" disable ></td>
//         <td><input type="text" value="${
//           prof.department_name || ""
//         }" class="prof-department"></td>
//         <td>
//           <button class="update-prof-btn" data-id="${
//             prof.professor_id
//           }">Update</button>
//         </td>
//         <td><button class="delete-prof-btn" data-id="${
//           prof.professor_id
//         }">Delete</button></td>
//       `;
//       tbody.appendChild(tr);
//     });

//     attachUpdateProfessorListeners();
//     attachDeleteProfessors();
//   } catch (err) {
//     console.error("Load Professors Error:", err);
//   }
// }

async function loadProfessors() {
  try {
    const res = await fetch("/admin/professors");
    const professors = await res.json();
    const tbody = document.querySelector("#professorsTable tbody");
    tbody.innerHTML = "";

    professors.forEach((prof) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="text" value="${prof.first_name || ""}" class="prof-first"></td>
        <td><input type="text" value="${prof.last_name || ""}" class="prof-last"></td>
        <td><input type="email" value="${prof.email || ""}" class="prof-email"></td>
        <td><input type="date" value="${prof.date_of_birth ? prof.date_of_birth.split("T")[0] : ""}" class="prof-dob"></td>
        <td><input type="text" value="${prof.phone || ""}" class="prof-phone"></td>
        <td><input type="text" value="${prof.address || ""}" class="prof-address"></td>
        <td><input type="date" value="${prof.hire_date ? prof.hire_date.split("T")[0] : ""}" class="prof-hire"></td>
        <td><input type="text" value="${prof.title || ""}" class="prof-title"></td>
        <td><input type="text" value="${prof.office || ""}" class="prof-office"></td>
        <td><input type="text" value="${prof.office_hours || ""}" class="prof-office-hours"></td>
        <td><input type="text" value="${prof.professor_number || ""}" class="prof-number" disabled></td>
        <td><input type="text" value="${prof.department_name || ""}" class="prof-department" disabled></td>
        <td class="actions-cell">
          <button class="btn primary update-prof-btn" data-id="${prof.professor_id}">Update</button>
          <button class="btn danger delete-prof-btn" data-id="${prof.professor_id}">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    attachUpdateProfessorListeners();
    attachDeleteProfessors();
  } catch (err) {
    console.error("Load Professors Error:", err);
  }
}


// Attach listeners to all update buttons
function attachUpdateProfessorListeners() {
  document.querySelectorAll(".update-prof-btn").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      const tr = e.target.closest("tr");
      const id = e.target.dataset.id;
      // Gather updated values
      const firstName = tr.querySelector(".prof-first").value.trim();
      const lastName = tr.querySelector(".prof-last").value.trim();
      const email = tr.querySelector(".prof-email").value.trim();
      const dob = tr.querySelector(".prof-dob").value;
      const phone = tr.querySelector(".prof-phone").value.trim();
      const address = tr.querySelector(".prof-address").value.trim();
      const hireDate = tr.querySelector(".prof-hire").value;
      const title = tr.querySelector(".prof-title").value.trim();
      const office = tr.querySelector(".prof-office").value.trim();
      const officeHours = tr.querySelector(".prof-office-hours").value.trim();
      const professorNumber = tr.querySelector(".prof-number").value.trim();
      const departmentId = tr.querySelector(".prof-department").value;

      // Basic validation (you can add more)
      if (!firstName || !lastName || !email || !professorNumber) {
        alert(
          "First name, last name, email, and professor number are required."
        );
        return;
      }

      try {
        const res = await fetch(`/admin/professors/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            email,
            date_of_birth: dob || null,
            phone,
            address,
            hire_date: hireDate || null,
            title,
            office,
            office_hours: officeHours,
            professor_number: professorNumber,
            department_name: departmentId || null,
          }),
        });

        const data = await res.json();
        alert(data.message || "Professor updated successfully.");
        loadProfessors();
      } catch (err) {
        console.error("Update Professor Error:", err);
        alert("Failed to update professor.");
      }
    })
  );
}

function attachDeleteProfessors() {
  document.querySelectorAll(".delete-prof-btn").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      const id = btn.dataset.id;
      if (!confirm("Are you sure you want to delete this professor?")) return;

      try {
        const res = await fetch(`/admin/professors/${id}`, {
          method: "DELETE",
        });
        const data = await res.json();
        alert(data.message);
        loadProfessors();
      } catch (err) {
        console.error("Delete Professor Error:", err);
        alert("Failed to delete professor.");
      }
    })
  );
}

document
  .getElementById("searchProfBtn")
  ?.addEventListener("click", async () => {
    const query = document.getElementById("searchProfInput").value.trim();
    if (!query) {
      alert("Please enter search text.");
      return;
    }

    try {
      const res = await fetch(
        `/admin/professors/search?q=${encodeURIComponent(query)}`
      );
      const professors = await res.json();
      const tbody = document.querySelector("#professorsTable tbody");
      tbody.innerHTML = "";

      professors.forEach((prof) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
         
  <td><input type="text" value="${prof.first_name}" class="prof-first" /></td>
  <td><input type="text" value="${prof.last_name}" class="prof-last" /></td>
  <td><input type="email" value="${prof.email}" class="prof-email" /></td>
  <td><input type="date" value="${
    prof.date_of_birth ? prof.date_of_birth.split("T")[0] : ""
  }" class="prof-dob" /></td>
  <td><input type="text" value="${prof.phone}" class="prof-phone" /></td>
  <td><textarea class="prof-address">${prof.address}</textarea></td>
  <td><input type="date" value="${
    prof.hire_date ? prof.hire_date.split("T")[0] : ""
  }" class="prof-hire" /></td>
  <td><input type="text" value="${prof.title}" class="prof-title" /></td>
  <td><input type="text" value="${prof.office}" class="prof-office" /></td>
  <td><input type="text" value="${
    prof.office_hours
  }" class="prof-office-hours" /></td>
  <td><input type="text" value="${
    prof.professor_number
  }" class="prof-number" /></td>
  <td><input type="text" value="${
    prof.department_name
  }" class="prof-department" /></td>
  <td><input type="hidden" value="${
    prof.department_id
  }" class="prof-dept-id" /></td>
  <td>
    <button class="update-prof-btn" data-id="${
      prof.professor_id
    }">Update</button>
    <button class="delete-prof-btn" data-id="${
      prof.professor_id
    }">Delete</button>
  </td>


        `;
        tbody.appendChild(tr);
      });

      attachUpdateProfessorListeners();
      //attachUpdateProfessors();
      attachDeleteProfessors();
    } catch (err) {
      console.error("Search Professors Error:", err);
    }
  });
